// * thanks https://github.com/dkaraush/particles for webgl version
var _a;
import { MOUNT_CLASS_TO } from '@config/debug';
import { animate } from '@helpers/animation';
import callbackify from '@helpers/callbackify';
import deferredPromise from '@helpers/cancellablePromise';
import customProperties from '@helpers/dom/customProperties';
import getUnsafeRandomInt from '@helpers/number/getUnsafeRandomInt';
import readValue from '@helpers/solid/readValue';
import { applyColorOnContext } from '@lib/lottie/lottiePlayer';
import rootScope from '@lib/rootScope';
import animationIntersector from '@components/animationIntersector';
import BluffSpoilerController from '@components/bluffSpoilerController';
import DotRendererCore, { buildDotRendererConfig, drawClippingCircle, getDefaultParticlesCount } from '@components/dotRendererCore';
import { drawImageFromSource } from '@components/messageSpoilerOverlay/drawImageFromSource';
import { adjustSpaceBetweenCloseRects, getInnerCustomRect, toDOMRectArray } from '@components/messageSpoilerOverlay/utils';
import { observeResize } from '@components/resizeObserver';
import { retainSpoilerRenderer } from '@components/spoilerRendererConnection';
import { animateValue, simpleEasing } from '@helpers/animateValue';
const SHADER_URLS = {
    vertex: 'assets/img/spoiler_vertex.glsl',
    fragment: 'assets/img/spoiler_fragment.glsl'
};
const TEXT_SPOILER_WIDTH = 240;
const TEXT_SPOILER_HEIGHT = 120;
const IMAGE_SPOILER_SIZE = 480;
const getTextSpoilerConfig = (dpr) => ({
    particlesCount: 4 * getDefaultParticlesCount(TEXT_SPOILER_WIDTH, TEXT_SPOILER_HEIGHT),
    noiseSpeed: 5,
    maxVelocity: 10,
    timeScale: 1.2,
    radius: 1.8 * dpr,
    forceMult: .2,
    velocityMult: .4,
    dampingMult: 2.2,
    longevity: 5.0
});
export class AnimationItemNested {
    constructor(options) {
        this.options = options;
        this.autoplay = true;
        this.loop = true;
        this.paused = true;
    }
    remove() {
        var _b, _c;
        this.pause();
        (_c = (_b = this.options).onDestroy) === null || _c === void 0 ? void 0 : _c.call(_b);
    }
    play() {
        if (!this.paused) {
            return;
        }
        this.paused = false;
        this.options.onPlay();
    }
    pause() {
        if (this.paused) {
            return;
        }
        this.paused = true;
        this.options.onPause();
    }
}
class DotRenderer {
    constructor() {
        this.drawCallbacks = new Map();
        this.targetCanvasesCount = 0;
        this.loop = true;
        const canvas = this.canvas = document.createElement('canvas');
        this.dpr = window.devicePixelRatio;
        canvas.classList.add('canvas-thumbnail', 'canvas-dots');
        this.paused = true;
        this.autoplay = true;
        this.tempId = 0;
        this.core = new DotRendererCore(canvas, SHADER_URLS);
    }
    resize(width, height, multiply, config = {}) {
        this.core.resize(width, height, this.dpr, buildDotRendererConfig(width, height, this.dpr, config));
    }
    draw() {
        if (!this.core.inited) {
            return;
        }
        this.core.draw();
        this.drawCallbacks.forEach((draw) => draw());
    }
    remove() {
        this.pause();
        this.destroy();
    }
    pause() {
        if (this.paused) {
            return;
        }
        this.paused = true;
        ++this.tempId;
    }
    // public renderFirstFrame() {
    //   if(!this.dots) {
    //     this.prepare();
    //   }
    //   this.draw();
    // }
    play() {
        if (!this.paused) {
            return;
        }
        this.paused = false;
        const tempId = ++this.tempId;
        this.core.lastDrawTime = Date.now();
        animate(() => {
            if (this.tempId !== tempId || this.paused) {
                return false;
            }
            this.draw();
            return true;
        });
    }
    init() {
        var _b;
        return (_b = this.initPromise) !== null && _b !== void 0 ? _b : (this.initPromise = callbackify(this.core.init(), () => {
            this.draw();
            return true;
        }));
    }
    destroy() {
        this.core.destroy();
    }
    static create(options) {
        if (BluffSpoilerController.isWorkerSimSupported()) {
            return this.createWithWorker(options);
        }
        const { width, height, middleware, animationGroup, config } = options;
        let { imageSpoilerInstance: instance } = this;
        if (!instance) {
            instance = this.imageSpoilerInstance = new _a();
            instance.resize(IMAGE_SPOILER_SIZE, IMAGE_SPOILER_SIZE);
            window.dotRenderer = instance;
        }
        // dotRenderer.renderFirstFrame();
        const dpr = window.devicePixelRatio;
        const { canvas, rotate, flipX, flipY } = this.createTargetCanvas(width, height, dpr);
        const context = canvas.getContext('2d');
        let revealAnimation;
        const x = getUnsafeRandomInt(0, instance.canvas.width - canvas.width);
        const y = getUnsafeRandomInt(0, instance.canvas.height - canvas.height);
        const draw = () => {
            const { width, height } = canvas;
            const isRevealed = (revealAnimation === null || revealAnimation === void 0 ? void 0 : revealAnimation.progress) >= 1;
            if (isRevealed)
                return;
            context.clearRect(0, 0, width, height);
            if (!revealAnimation) {
                context.drawImage(instance.canvas, x, y, width, height, 0, 0, width, height);
            }
            else {
                const { progress, transformedCoords, underLyingCtx, maxDist, maxDistUnderlyingCanvas, underlyingCanvasClickCoords } = revealAnimation;
                // Zoom (push) the particles
                const scaledProgress = Math.pow(progress, 2) /* * Math.sqrt(progress) */ * 0.5;
                context.drawImage(instance.canvas, x + transformedCoords.x * scaledProgress, y + transformedCoords.y * scaledProgress, width * (1 - scaledProgress), height * (1 - scaledProgress), 0, 0, width, height);
                // Draw a clipping circle growing from where the user clicked
                drawClippingCircle(context, progress, transformedCoords, maxDist, instance.dpr);
                drawClippingCircle(underLyingCtx, progress, underlyingCanvasClickCoords, maxDistUnderlyingCanvas, instance.dpr);
            }
            if (config === null || config === void 0 ? void 0 : config.color) {
                applyColorOnContext(context, '#' + config.color.toString(16), 0, 0, width, height);
            }
        };
        ++instance.targetCanvasesCount;
        const animation = new AnimationItemNested({
            onPlay: () => {
                instance.drawCallbacks.set(canvas, draw);
                instance.play();
            },
            onPause: () => {
                instance.drawCallbacks.delete(canvas);
                if (!instance.drawCallbacks.size) {
                    instance.pause();
                }
            },
            onDestroy: () => {
                if (!--instance.targetCanvasesCount) {
                    instance.remove();
                    this.imageSpoilerInstance = undefined;
                }
            }
        });
        animationIntersector.addAnimation({
            animation,
            group: animationGroup,
            observeElement: canvas,
            controlled: middleware,
            type: 'dots'
        });
        function revealWithAnimation(event, underLyingCanvas) {
            if (!('clientX' in event && 'clientY' in event))
                return false;
            const bcr = canvas.getBoundingClientRect();
            const rectX = event.clientX - bcr.left;
            const rectY = event.clientY - bcr.top;
            let transX = rectX, transY = rectY;
            if (Number(rotate) + Number(flipX) === 1) {
                transX = bcr.width - rectX;
            }
            if (Number(rotate) + Number(flipY) === 1) {
                transY = bcr.height - rectY;
            }
            const distToMargin = Math.max(Math.hypot(rectX, rectY), Math.hypot(bcr.width - rectX, rectY), Math.hypot(rectX, bcr.height - rectY), Math.hypot(bcr.width - rectX, bcr.height - rectY));
            const maxDist = distToMargin * instance.dpr + 50;
            revealAnimation = {
                underlyingCanvasClickCoords: {
                    x: rectX * underLyingCanvas.width / bcr.width,
                    y: rectY * underLyingCanvas.height / bcr.height
                },
                transformedCoords: {
                    x: transX * instance.dpr,
                    y: transY * instance.dpr
                },
                maxDist,
                maxDistUnderlyingCanvas: maxDist / canvas.width * underLyingCanvas.width,
                underLyingCtx: underLyingCanvas.getContext('2d'),
                progress: 0
            };
            const deferred = deferredPromise();
            animateValue(0, 1, 800 + (400 /* px/ms */ - distToMargin), (v) => {
                revealAnimation.progress = v;
                draw();
            }, {
                onEnd: () => void deferred.resolve(),
                easing: simpleEasing
            });
            return deferred;
        }
        const result = {
            canvas,
            readyResult: width && ( /* dotRenderer.resize(width, height, multiply, config),  */instance.init()),
            revealWithAnimation
        };
        this.createdImageSpoilers.set(canvas, result);
        return result;
    }
    static getShaderURLs() {
        return {
            vertexURL: new URL(SHADER_URLS.vertex, window.location.href).href,
            fragmentURL: new URL(SHADER_URLS.fragment, window.location.href).href
        };
    }
    static retainConnection() {
        var _b;
        ++this.connectionUsers;
        return (_b = this.connection) !== null && _b !== void 0 ? _b : (this.connection = retainSpoilerRenderer((message) => {
            var _b, _c;
            if (message.type === 'media-inited') {
                (_b = this.mediaWorkerReady) === null || _b === void 0 ? void 0 : _b.resolve();
            }
            else if (message.type === 'text-inited') {
                (_c = this.textWorkerReady) === null || _c === void 0 ? void 0 : _c.resolve();
            }
        }));
    }
    static releaseConnection() {
        if (--this.connectionUsers || !this.connection)
            return;
        this.connection.release();
        this.connection = undefined;
        this.mediaInited = this.textInited = false;
        this.mediaWorkerReady = this.textWorkerReady = undefined;
    }
    static initMediaSim() {
        if (this.mediaInited)
            return;
        this.mediaInited = true;
        this.mediaWorkerReady = deferredPromise();
        const dpr = window.devicePixelRatio;
        this.connection.postMessage(Object.assign({ type: 'media-init', width: IMAGE_SPOILER_SIZE, height: IMAGE_SPOILER_SIZE, dpr, config: buildDotRendererConfig(IMAGE_SPOILER_SIZE, IMAGE_SPOILER_SIZE, dpr) }, this.getShaderURLs()));
    }
    static initTextSim() {
        if (this.textInited)
            return;
        this.textInited = true;
        this.textWorkerReady = deferredPromise();
        const dpr = Math.min(2, window.devicePixelRatio);
        this.connection.postMessage(Object.assign({ type: 'text-init', width: TEXT_SPOILER_WIDTH, height: TEXT_SPOILER_HEIGHT, dpr, config: buildDotRendererConfig(TEXT_SPOILER_WIDTH, TEXT_SPOILER_HEIGHT, dpr, getTextSpoilerConfig(dpr)) }, this.getShaderURLs()));
    }
    /**
     * Shared between the worker and the legacy paths: the target canvas with the
     * per-instance rotation/flip disguising that all the spoilers sample the same
     * simulation
     */
    static createTargetCanvas(width, height, dpr) {
        const index = ++this.createdIndex;
        const canvas = document.createElement('canvas');
        canvas.classList.add('canvas-thumbnail', 'canvas-dots');
        if (width) {
            canvas.width = width * dpr;
            canvas.height = height * dpr;
        }
        const rotate = (index % 4) === 1;
        const flipX = (index % 4) === 2;
        const flipY = (index % 4) === 3;
        const transforms = [
            rotate && 'rotate(180deg)',
            flipX && 'scaleX(-1)',
            flipY && 'scaleY(-1)'
        ].filter(Boolean);
        if (transforms.length) {
            canvas.style.transform = transforms.join(' ');
        }
        return { canvas, rotate, flipX, flipY };
    }
    /**
     * Same as the legacy path below, but the simulation, the per-target drawing and
     * the reveal effect all run inside a worker on transferred OffscreenCanvases —
     * the main thread only forwards play/pause/reveal events. Only the clipping hole
     * on the underlying thumbnail stays here, that canvas is owned by the media code.
     */
    static createWithWorker({ width, height, middleware, animationGroup, config }) {
        const connection = this.retainConnection();
        this.initMediaSim();
        const dpr = window.devicePixelRatio;
        const { canvas, rotate, flipX, flipY } = this.createTargetCanvas(width, height, dpr);
        const id = this.createdIndex;
        const simSize = IMAGE_SPOILER_SIZE * dpr;
        const x = getUnsafeRandomInt(0, simSize - canvas.width);
        const y = getUnsafeRandomInt(0, simSize - canvas.height);
        const offscreen = canvas.transferControlToOffscreen();
        connection.postMessage({
            type: 'media-attach',
            id,
            canvas: offscreen,
            x,
            y,
            color: (config === null || config === void 0 ? void 0 : config.color) ? '#' + config.color.toString(16) : undefined
        }, [offscreen]);
        const animation = new AnimationItemNested({
            onPlay: () => { var _b; return (_b = this.connection) === null || _b === void 0 ? void 0 : _b.postMessage({ type: 'media-play', id }); },
            onPause: () => { var _b; return (_b = this.connection) === null || _b === void 0 ? void 0 : _b.postMessage({ type: 'media-pause', id }); },
            onDestroy: () => {
                var _b;
                (_b = this.connection) === null || _b === void 0 ? void 0 : _b.postMessage({ type: 'media-detach', id });
                this.releaseConnection();
            }
        });
        animationIntersector.addAnimation({
            animation,
            group: animationGroup,
            observeElement: canvas,
            controlled: middleware,
            type: 'dots'
        });
        const revealWithAnimation = (event, underLyingCanvas) => {
            var _b;
            if (!('clientX' in event && 'clientY' in event))
                return false;
            const bcr = canvas.getBoundingClientRect();
            const rectX = event.clientX - bcr.left;
            const rectY = event.clientY - bcr.top;
            let transX = rectX, transY = rectY;
            if (Number(rotate) + Number(flipX) === 1) {
                transX = bcr.width - rectX;
            }
            if (Number(rotate) + Number(flipY) === 1) {
                transY = bcr.height - rectY;
            }
            const distToMargin = Math.max(Math.hypot(rectX, rectY), Math.hypot(bcr.width - rectX, rectY), Math.hypot(rectX, bcr.height - rectY), Math.hypot(bcr.width - rectX, bcr.height - rectY));
            const maxDist = distToMargin * dpr + 50;
            const duration = 800 + (400 /* px/ms */ - distToMargin);
            (_b = this.connection) === null || _b === void 0 ? void 0 : _b.postMessage({
                type: 'media-reveal',
                id,
                coords: { x: transX * dpr, y: transY * dpr },
                maxDist,
                duration
            });
            const underLyingCtx = underLyingCanvas.getContext('2d');
            const underlyingCanvasClickCoords = {
                x: rectX * underLyingCanvas.width / bcr.width,
                y: rectY * underLyingCanvas.height / bcr.height
            };
            const maxDistUnderlyingCanvas = maxDist / canvas.width * underLyingCanvas.width;
            const deferred = deferredPromise();
            animateValue(0, 1, duration, (v) => {
                drawClippingCircle(underLyingCtx, v, underlyingCanvasClickCoords, maxDistUnderlyingCanvas, dpr);
            }, {
                onEnd: () => void deferred.resolve(),
                easing: simpleEasing
            });
            return deferred;
        };
        const result = {
            canvas,
            readyResult: width && this.mediaWorkerReady,
            revealWithAnimation
        };
        this.createdImageSpoilers.set(canvas, result);
        return result;
    }
    static getImageSpoilerByElement(element) {
        return this.createdImageSpoilers.get(element);
    }
    static getTextSpoilerInstance() {
        if (this.textSpoilerInstance)
            return this.textSpoilerInstance;
        const instance = this.textSpoilerInstance = new _a();
        /**
         * Bigger DPR will make a visible separation between drawn chunks (when text spoilers are huge)
         * Do not make this bigger, unless there is a way to mirror the dot on the other side when it is close to some margin
         */
        instance.dpr = Math.min(2, window.devicePixelRatio);
        instance.resize(TEXT_SPOILER_WIDTH, TEXT_SPOILER_HEIGHT, undefined, getTextSpoilerConfig(instance.dpr));
        MOUNT_CLASS_TO.textSpoilerRenderer = instance;
        return instance;
    }
    static attachTextSpoilerTarget({ middleware, animationGroup, canvas, draw, observeElement = canvas, onDestroy }) {
        const instance = this.getTextSpoilerInstance();
        ++instance.targetCanvasesCount;
        const animation = new AnimationItemNested({
            onPlay: () => {
                instance.drawCallbacks.set(canvas, draw);
                instance.play();
            },
            onPause: () => {
                instance.drawCallbacks.delete(canvas);
                if (!instance.drawCallbacks.size) {
                    instance.pause();
                }
            },
            onDestroy: () => {
                if (!--instance.targetCanvasesCount) {
                    instance.remove();
                    this.textSpoilerInstance = undefined;
                }
                onDestroy === null || onDestroy === void 0 ? void 0 : onDestroy();
            }
        });
        animationIntersector.addAnimation({
            animation,
            group: animationGroup,
            observeElement,
            controlled: middleware,
            type: 'dots'
        });
        return {
            animation,
            sourceCanvas: instance.canvas,
            dpr: instance.dpr,
            readyResult: instance.init()
        };
    }
    /**
     * The worker counterpart of attachTextSpoilerTarget: the overlay canvas is
     * transferred to the worker, which draws and animates it from pushed geometry —
     * the DOM measurements stay on the main thread (see MessageSpoilerOverlay)
     */
    static attachTextSpoilerOverlay({ canvas, middleware, animationGroup, observeElement = canvas, onDestroy }) {
        const connection = this.retainConnection();
        this.initTextSim();
        const id = ++this.createdIndex;
        const dpr = Math.min(2, window.devicePixelRatio);
        const offscreen = canvas.transferControlToOffscreen();
        connection.postMessage({ type: 'overlay-attach', id, canvas: offscreen, dpr }, [offscreen]);
        const animation = new AnimationItemNested({
            onPlay: () => { var _b; return (_b = this.connection) === null || _b === void 0 ? void 0 : _b.postMessage({ type: 'overlay-play', id }); },
            onPause: () => { var _b; return (_b = this.connection) === null || _b === void 0 ? void 0 : _b.postMessage({ type: 'overlay-pause', id }); },
            onDestroy: () => {
                var _b;
                (_b = this.connection) === null || _b === void 0 ? void 0 : _b.postMessage({ type: 'overlay-detach', id });
                this.releaseConnection();
                onDestroy === null || onDestroy === void 0 ? void 0 : onDestroy();
            }
        });
        animationIntersector.addAnimation({
            animation,
            group: animationGroup,
            observeElement,
            controlled: middleware,
            type: 'dots'
        });
        return {
            animation,
            dpr,
            readyResult: this.textWorkerReady,
            overlay: {
                update: (payload) => { var _b; return (_b = this.connection) === null || _b === void 0 ? void 0 : _b.postMessage(Object.assign({ type: 'overlay-update', id }, payload)); },
                unwrap: (coords, maxDist, duration) => { var _b; return (_b = this.connection) === null || _b === void 0 ? void 0 : _b.postMessage({ type: 'overlay-unwrap', id, coords, maxDist, duration }); },
                wrap: (duration) => { var _b; return (_b = this.connection) === null || _b === void 0 ? void 0 : _b.postMessage({ type: 'overlay-wrap', id, duration }); },
                reset: () => { var _b; return (_b = this.connection) === null || _b === void 0 ? void 0 : _b.postMessage({ type: 'overlay-reset', id }); },
                clear: () => { var _b; return (_b = this.connection) === null || _b === void 0 ? void 0 : _b.postMessage({ type: 'overlay-clear', id }); }
            }
        };
    }
    static attachBluffTextSpoilerTarget(element, textColor) {
        // * a reconnect must repaint with the CURRENT color, so it re-attaches without one
        BluffSpoilerController.observeReconnection(element, (el) => this.attachBluffTextSpoilerTarget(el));
        if (textColor !== undefined) {
            this.inlineSpoilerTextColors.set(element, textColor);
        }
        const canvas = element.querySelector('.bluff-spoiler-canvas');
        if (!canvas)
            return;
        if (BluffSpoilerController.isWorkerSimSupported()) {
            this.attachBluffTextSpoilerTargetWithWorker(element, canvas);
        }
        else {
            this.attachBluffTextSpoilerTargetOnMain(element, canvas);
        }
    }
    static watchInlineSpoiler(element, update) {
        const wasEmpty = !this.inlineSpoilerUpdates.size;
        this.inlineSpoilerUpdates.set(element, update);
        const unobserve = observeResize(element, update);
        if (wasEmpty) {
            rootScope.addEventListener('theme_changed', this.onInlineAppearanceUpdate);
            rootScope.addEventListener('chat_background_set', this.onInlineAppearanceUpdate);
        }
        return () => {
            unobserve();
            this.inlineSpoilerUpdates.delete(element);
            if (!this.inlineSpoilerUpdates.size) {
                rootScope.removeEventListener('theme_changed', this.onInlineAppearanceUpdate);
                rootScope.removeEventListener('chat_background_set', this.onInlineAppearanceUpdate);
            }
        };
    }
    /**
     * Recolor the already rendered spoilers inside `container` — for text that is
     * repainted by CSS alone (e.g. a chat list row becoming active), the same way
     * `CustomEmojiRendererElement.setTextColor` recolors the custom emoji next to them.
     */
    static setInlineSpoilersTextColor(container, textColor) {
        this.inlineSpoilerUpdates.forEach((update, element) => {
            if (this.inlineSpoilerTextColors.get(element) === textColor || !container.contains(element)) {
                return;
            }
            this.inlineSpoilerTextColors.set(element, textColor);
            update();
        });
    }
    static getInlineSpoilerParticleColor(element) {
        // * without a color passed down, fall back to whatever the text around it ended up being
        const property = readValue(this.inlineSpoilerTextColors.get(element));
        return property ? customProperties.getPropertyAsColor(property) : getComputedStyle(element).color;
    }
    static getBluffTextSpoilerState(element, canvas, dpr) {
        const bounds = element.getBoundingClientRect();
        if (!bounds.width || !bounds.height)
            return;
        canvas.style.width = bounds.width + 'px';
        canvas.style.height = bounds.height + 'px';
        const canvasBounds = canvas.getBoundingClientRect();
        const currentLeft = parseFloat(canvas.style.left) || 0;
        const currentTop = parseFloat(canvas.style.top) || 0;
        canvas.style.left = currentLeft + bounds.left - canvasBounds.left + 'px';
        canvas.style.top = currentTop + bounds.top - canvasBounds.top + 'px';
        const rects = adjustSpaceBetweenCloseRects(toDOMRectArray(element.getClientRects()).map((rect) => getInnerCustomRect(bounds, rect)));
        return {
            width: Math.round(bounds.width * dpr),
            height: Math.round(bounds.height * dpr),
            rects,
            backgroundColor: 'transparent',
            particleColor: this.getInlineSpoilerParticleColor(element)
        };
    }
    static attachBluffTextSpoilerTargetWithWorker(element, canvas) {
        let destroyed = false;
        let unwatch;
        const target = this.attachTextSpoilerOverlay({
            canvas,
            animationGroup: 'BLUFF-SPOILER',
            observeElement: element,
            onDestroy: () => {
                destroyed = true;
                unwatch === null || unwatch === void 0 ? void 0 : unwatch();
                element.classList.remove('is-visible');
                canvas.replaceWith(canvas.cloneNode(false));
            }
        });
        const update = () => {
            const state = this.getBluffTextSpoilerState(element, canvas, target.dpr);
            if (state)
                target.overlay.update(state);
        };
        unwatch = this.watchInlineSpoiler(element, update);
        callbackify(target.readyResult, () => {
            if (destroyed)
                return;
            update();
            requestAnimationFrame(() => !destroyed && element.classList.add('is-visible'));
        });
        requestAnimationFrame(() => !destroyed && update());
    }
    static attachBluffTextSpoilerTargetOnMain(element, canvas) {
        const context = canvas.getContext('2d');
        let state;
        let destroyed = false;
        const draw = () => {
            const { sourceCanvas, dpr } = target;
            if (!state || !sourceCanvas)
                return;
            context.clearRect(0, 0, canvas.width, canvas.height);
            for (const rect of state.rects) {
                const x = rect.left * dpr;
                const y = rect.top * dpr;
                const width = rect.width * dpr;
                const height = rect.height * dpr;
                drawImageFromSource(context, sourceCanvas, x, y, width, height, x, y, width, height);
                applyColorOnContext(context, state.particleColor, x, y, width, height);
            }
            element.classList.add('is-visible');
        };
        const update = () => {
            const newState = this.getBluffTextSpoilerState(element, canvas, target.dpr);
            if (!newState)
                return;
            state = newState;
            if (canvas.width !== state.width || canvas.height !== state.height) {
                canvas.width = state.width;
                canvas.height = state.height;
            }
            draw();
        };
        let unwatch;
        const target = this.attachTextSpoilerTarget({
            canvas,
            draw,
            animationGroup: 'BLUFF-SPOILER',
            observeElement: element,
            onDestroy: () => {
                destroyed = true;
                unwatch === null || unwatch === void 0 ? void 0 : unwatch();
                element.classList.remove('is-visible');
            }
        });
        unwatch = this.watchInlineSpoiler(element, update);
        callbackify(target.readyResult, () => !destroyed && update());
        requestAnimationFrame(() => !destroyed && update());
    }
}
_a = DotRenderer;
DotRenderer.createdIndex = -1;
DotRenderer.createdImageSpoilers = new WeakMap();
DotRenderer.connectionUsers = 0; // media targets + overlay targets
DotRenderer.mediaInited = false;
DotRenderer.textInited = false;
// * the color outlives the target it was rendered on: the element can be detached and
// * reconnected (see BluffSpoilerController), the recolored spoiler must survive that
DotRenderer.inlineSpoilerTextColors = new WeakMap();
DotRenderer.inlineSpoilerUpdates = new Map();
DotRenderer.onInlineAppearanceUpdate = () => _a.inlineSpoilerUpdates.forEach((update) => update());
export default DotRenderer;
MOUNT_CLASS_TO['DotRenderer'] = DotRenderer;
