import IS_APPLE_MX from '@environment/appleMx';
import {IS_ANDROID, IS_APPLE_MOBILE, IS_APPLE, IS_SAFARI} from '@environment/userAgent';
import EventListenerBase from '@helpers/eventListenerBase';
import {doubleRaf} from '@helpers/schedulers';
import mediaSizes from '@helpers/mediaSizes';
import clamp from '@helpers/number/clamp';
import lottieMessagePort from '@lib/lottie/lottieMessagePort';
import SHOULD_RENDER_OFFSCREEN from '@lib/lottie/shouldRenderOffscreen';
import IS_IMAGE_BITMAP_SUPPORTED from '@environment/imageBitmapSupport';
import framesCache, {FramesCache} from '@helpers/framesCache';
import customProperties from '@helpers/dom/customProperties';
import resolveValue from '@helpers/resolveValue';
import applyColorOnContext, {lottieColorToString} from '@helpers/canvas/applyColorOnContext';
import {ensureCompositor, ensureDecodeChannel} from '@lib/customEmoji/compositorChannels';
import compositorMessagePort from '@lib/customEmoji/compositorMessagePort';
import IS_SHARED_WORKER_OFFSCREEN_CANVAS_SUPPORTED from '@environment/sharedWorkerOffscreenCanvasSupport';
export {applyColorOnContext};
export function isLottieTeardownError(error) {
    return error?.type === 'ITEM_DESTROYED';
}
// Wall-clock frame advance matching tdesktop's Ui::AnimatedIcon / Lottie::Player:
// given elapsed intervals (`steps >= 1`), jump directly to the wall-clock target frame
// instead of stepping 1 frame per tick (which slows down animations whenever rendering
// or worker IPC exceeds 1000 / fps ms).
export function computeWallClockFrameAdvance({
    curFrame,
    minFrame,
    maxFrame,
    skipDelta,
    direction,
    loop,
    playedTimes = 0,
    steps = 1
}) {
    const forwards = direction === 1;
    const endBound = forwards ? maxFrame : minFrame;
    const startBound = forwards ? minFrame : maxFrame;
    const stepCount = Math.max(1, Math.floor(steps));
    const delta = Math.max(1, skipDelta || 1);
    const span = maxFrame - minFrame;
    if(span <= 0) {
        if(!loop) {
            return {frame: endBound, lapsCompleted: 1, ended: true};
        }
        if(typeof loop === 'number') {
            const lapsCompleted = Math.min(stepCount, Math.max(0, loop - playedTimes));
            return {frame: endBound, lapsCompleted, ended: (playedTimes + lapsCompleted) >= loop};
        }
        return {frame: endBound, lapsCompleted: stepCount, ended: false};
    }
    const stepsToBound = Math.max(0, Math.floor((forwards ? (maxFrame - curFrame) : (curFrame - minFrame)) / delta));
    const isFinalStep = (frame) => forwards ? (frame + delta) > maxFrame : (frame - delta) < minFrame;
    if(stepCount <= stepsToBound) {
        const frame = forwards ? curFrame + stepCount * delta : curFrame - stepCount * delta;
        if(isFinalStep(frame)) {
            if(!loop) {
                return {frame: endBound, lapsCompleted: 1, ended: true};
            }
            if(typeof loop === 'number' && (playedTimes + 1) >= loop) {
                return {frame: endBound, lapsCompleted: 1, ended: true};
            }
        }
        return {frame, lapsCompleted: 0, ended: false};
    }
    if(!loop) {
        return {frame: endBound, lapsCompleted: 1, ended: true};
    }
    const lapSteps = Math.floor(span / delta) + 1;
    const remaining = stepCount - stepsToBound - 1;
    const wraps = 1 + Math.floor(remaining / lapSteps);
    if(typeof loop === 'number' && (playedTimes + wraps) >= loop) {
        return {
            frame: endBound,
            lapsCompleted: Math.max(1, loop - playedTimes),
            ended: true
        };
    }
    const offset = (remaining % lapSteps) * delta;
    const frame = forwards ? startBound + offset : startBound - offset;
    if(typeof loop === 'number' && (playedTimes + wraps + 1) >= loop && isFinalStep(frame)) {
        return {
            frame: endBound,
            lapsCompleted: wraps + 1,
            ended: true
        };
    }
    return {frame, lapsCompleted: wraps, ended: false};
}
export function getLottiePixelRatio(width, height, needUpscale) {
    let pixelRatio = clamp(window.devicePixelRatio, 1, 2);
    if(pixelRatio > 1 && !needUpscale) {
        if(width > 90 && height > 90) {
            if(!IS_APPLE && mediaSizes.isMobile) {
                pixelRatio = 1;
            }
        }
        else if((width > 60 && height > 60) || IS_ANDROID) {
            pixelRatio = Math.max(1.5, pixelRatio - 1.5);
        }
    }
    return pixelRatio;
}
// doubleRaf cycles ensurePresented waits after the present ack before reporting the frame on screen
// (see ensurePresented). Empirically tuned against the no-blink e2e test.
const PRESENT_PAINT_WAITS = 3;
class LottiePlayer extends EventListenerBase {
    constructor({el, options}) {
        super(true);
        this.offscreen = false;
        this.width = 0;
        this.height = 0;
        this.destroyed = false;
        this.paused = true;
        // public paused = false;
        this.direction = 1;
        this.speed = 1;
        this.autoplay = true;
        this.loop = true;
        this.group = '';
        this.cachingDelta = 0;
        this.playedTimes = 0;
        this.failed = false;
        this.reqId = lottieMessagePort.getNextTaskId();
        this.workerId = lottieMessagePort.getNextWorkerIndex();
        this.el = el;
        for(const i in options) {
            if(this.hasOwnProperty(i)) {
                // @ts-ignore
                this[i] = options[i];
            }
        }
        this._loop = this.loop;
        this._autoplay = this.autoplay;
        // ! :(
        this.initFrame = options.initFrame;
        this.color = options.color;
        this.textColor = options.textColor;
        this.name = options.name;
        this.skipFirstFrameRendering = options.skipFirstFrameRendering;
        this.toneIndex = options.toneIndex;
        this.raw = false;
        this.liteModeKey = options.liteModeKey;
        if(this.name) {
            this.cacheName = LottiePlayer.CACHE.generateName(this.name, this.width, this.height, this.color, this.toneIndex);
        }
        const eligible = SHOULD_RENDER_OFFSCREEN &&
            !options.noOffscreen &&
            !options.canvas && // LottieIcon shares ONE caller canvas across players
            !this.raw;
        this.offscreen = !eligible ? false : (options.sync ? (options.compositorDelivery ? 'emoji' : false) : 'canvas');
        // OffscreenCanvas present is incompatible with a SharedWorker (see
        // IS_SHARED_WORKER_OFFSCREEN_CANVAS_SUPPORTED), so route 'canvas' stickers through the per-tab
        // compositor worker; the shared lottie worker keeps decoding and just ships ImageBitmaps.
        this.offscreenViaCompositor = this.offscreen === 'canvas' && !IS_SHARED_WORKER_OFFSCREEN_CANVAS_SUPPORTED;
        if(this.offscreen && this.cacheName) {
            this.workerId = lottieMessagePort.getWorkerIndexForName(this.cacheName); // cache-affine routing, cross-tab sharing for free
        }
        // * Skip ratio (30fps)
        let skipRatio;
        if(options.skipRatio !== undefined)
            skipRatio = options.skipRatio;
        else if((IS_ANDROID || IS_APPLE_MOBILE || (IS_APPLE && !IS_SAFARI && !IS_APPLE_MX)) &&
            this.width < 100 &&
            this.height < 100 &&
            !options.needUpscale) {
            skipRatio = 0.5;
        }
        this.skipDelta = skipRatio !== undefined ? 1 / skipRatio | 0 : 1;
        // options.needUpscale = true;
        // * Pixel ratio
        const pixelRatio = this.pixelRatio = getLottiePixelRatio(this.width, this.height, options.needUpscale);
        this.width = Math.round(this.width * pixelRatio);
        this.height = Math.round(this.height * pixelRatio);
        // options.noCache = true;
        // * Cache frames params
        if(!options.noCache /*  && false */) {
            // проверка на размер уже после скейлинга, сделано для попапа и сайдбара, где стикеры 80х80 и 68х68, туда нужно 75%
            if(IS_APPLE && this.width > 100 && this.height > 100) {
                this.cachingDelta = 2; // 2 // 50%
            }
            else if(this.width < 100 && this.height < 100) {
                this.cachingDelta = Infinity; // 100%
            }
            else {
                this.cachingDelta = 4; // 75%
            }
        }
        // this.cachingDelta = Infinity;
        // this.cachingDelta = 0;
        // if(isApple) {
        //   this.cachingDelta = 0; //2 // 50%
        // }
        if(this.offscreen === 'emoji') {
            this.canvas = []; // pixels live on the compositor's renderer canvas, never on own canvases
        }
        else if(!this.canvas) {
            this.canvas = this.createCanvases(pixelRatio);
            if(this.offscreen) {
                this.offscreenCanvases = this.canvas.map((canvas) => {
                    canvas.dataset.offscreen = '1';
                    return canvas.transferControlToOffscreen();
                });
            }
        }
        if(this.offscreen) {
            this.contexts = [];
            this.cache = FramesCache.createCache(); // offscreen players never touch the UI framesCache
        }
        else {
            this.initLegacySurfaces();
        }
    }
    createCanvases(pixelRatio) {
        return this.el.map(() => {
            const canvas = document.createElement('canvas');
            canvas.classList.add('lottie');
            canvas.width = this.width;
            canvas.height = this.height;
            canvas.dpr = pixelRatio;
            return canvas;
        });
    }
    // legacy surface state: contexts + raw-path buffers + UI-cache binding;
    // shared by the constructor and the offscreen-load retry belt so they cannot drift
    initLegacySurfaces() {
        var _a;
        this.contexts = this.canvas.map((canvas) => canvas.getContext('2d'));
        if(!IS_IMAGE_BITMAP_SUPPORTED || this.raw) {
            this.imageData = new ImageData(this.width, this.height);
            this.clamped = new Uint8ClampedArray(this.width * this.height * 4);
        }
        if(this.name) {
            this.cache = LottiePlayer.CACHE.getCache(this.cacheName);
        }
        else {
            (_a = this.cache) !== null && _a !== void 0 ? _a : (this.cache = FramesCache.createCache());
        }
    }
    setSize(width, height) {
        this.width = width;
        this.height = height;
        if(this.offscreen) { // writing a transferred placeholder's .width throws
            if(this.offscreenViaCompositor) {
                compositorMessagePort.invokeCompositorVoid('resizeSticker', {reqId: this.reqId, width, height});
            }
            else {
                this.sendQueryVoid('resizeCanvases', {width, height});
            }
            return;
        }
        this.canvas.forEach((canvas) => {
            canvas.width = width;
            canvas.height = height;
        });
    }
    clearCache() {
        if(this.offscreen) {
            this.sendQueryVoid('clearFramesCache');
            return;
        }
        if(this.cachingDelta === Infinity) {
            return;
        }
        if(this.cacheName && this.cache.counter > 1) { // skip clearing because same sticker can be still visible
            return;
        }
        this.cache.clearCache();
    }
    clearCacheWhenSafe() {
        if(this.offscreen) { // the worker protects the staged bitmap - no rafId deferral needed
            this.clearCache();
            return;
        }
        if(this.rafId) { // * fix early cache clearing
            this.clearCacheOnRafId = this.rafId;
        }
        else {
            this.clearCache();
        }
    }
    sendQuery(method, payload, transfer) {
        return lottieMessagePort.invokeLottie(this.workerId, method, Object.assign(Object.assign({}, payload), {reqId: this.reqId}), transfer);
    }
    fail(error) {
        if(this.destroyed || this.failed) {
            return;
        }
        this.failed = true;
        this.error = error;
        this.dispatchEvent('error', error);
    }
    get hasFailed() {
        return this.failed;
    }
    sendQueryVoid(method, payload, transfer) {
        lottieMessagePort.invokeLottieVoid(this.workerId, method, Object.assign(Object.assign({}, payload), {reqId: this.reqId}), transfer);
    }
    exportFrame(frameNo) {
        return this.sendQuery('exportFrame', {frameNo});
    }
    nudgePresent() {
        if(this.offscreen === 'canvas' && this.renderedFirstFrame) {
            if(this.offscreenViaCompositor) {
                compositorMessagePort.invokeCompositorVoid('presentSticker', {reqId: this.reqId});
            }
            else {
                this.sendQueryVoid('presentFrame', {frameNo: this.curFrame});
            }
        }
    }
    // Resolve once the current frame is on the placeholder canvas, so a caller can drop the underlay
    // (instantly, no fade) without flashing a blank cell. Re-present the staged frame (a commit made
    // while the canvas was DETACHED can be lost) and wait for the worker ack, then wait a few of the
    // tab's own paints - the SharedWorker pushes the placeholder some frames after the ack and there's
    // no event for it, so PRESENT_PAINT_WAITS is the empirical margin that clears that gap (validated
    // by the no-blink e2e test). Non-offscreen players paint synchronously, so they resolve at once.
    async ensurePresented() {
        if(this.offscreen !== 'canvas' || !this.renderedFirstFrame || this.destroyed) {
            return;
        }
        if(this.offscreenViaCompositor) { // await the compositor's blit so the underlay isn't dropped over an unpainted canvas
            await compositorMessagePort.invokeCompositor('presentSticker', {reqId: this.reqId}).catch(() => { });
        }
        else {
            await this.sendQuery('presentFrame', {frameNo: this._curFrame}).catch(() => { });
        }
        for(let i = 0; i < PRESENT_PAINT_WAITS && !this.destroyed; ++i) {
            await doubleRaf();
        }
    }
    get hasRenderedFirstFrame() {
        return this.renderedFirstFrame;
    }
    // Unlike the event, fires even when the first frame was already rendered
    // (for example, for a player that was prepared in advance).
    onFirstFrame(callback) {
        if(this.renderedFirstFrame) {
            callback();
        }
        else {
            this.addEventListener('firstFrame', callback, {once: true});
        }
    }
    getResolvedColor() {
        if(this.color) {
            return lottieColorToString(this.color);
        }
        if(this.textColor) {
            return customProperties.getPropertyAsColor(resolveValue(this.textColor));
        }
    }
    sendColorToWorker(reTint) {
        if(this.offscreenViaCompositor) { // the worker holds no canvas; the compositor does the tint
            compositorMessagePort.invokeCompositorVoid('configSticker', {reqId: this.reqId, color: this.getResolvedColor()});
            return;
        }
        this.sendQueryVoid('setColor', {color: this.getResolvedColor(), reTint});
    }
    loadFromData(data, wasmUrl) {
        var _a;
        if(this.offscreenViaCompositor) {
            // decode stays in the shared lottie worker; present goes to the per-tab compositor. Attach our
            // canvas(es) there and have the worker ship ImageBitmaps over the decode port (like the emoji path).
            ensureCompositor();
            ensureDecodeChannel(this.workerId);
            compositorMessagePort.invokeCompositorVoid('attachSticker', {
                reqId: this.reqId,
                canvases: this.offscreenCanvases || [],
                color: this.getResolvedColor()
            }, (_a = this.offscreenCanvases) === null || _a === void 0 ? void 0 : _a.slice());
        }
        else if(this.offscreen === 'emoji') {
            // FIFO: the compositor port rides the same UI->worker port as this loadFromData,
            // so the worker holds it before this item's first frame
            ensureDecodeChannel(this.workerId);
        }
        const compositorDelivery = this.offscreen === 'emoji' || this.offscreenViaCompositor;
        const offscreen = this.offscreen ? {
            canvases: compositorDelivery ? [] : (this.offscreenCanvases || []), // compositor delivery => worker holds no canvas
            cacheName: this.cacheName,
            cachingDelta: this.cachingDelta, // Apple heuristics ship unchanged
            color: compositorDelivery ? undefined : this.getResolvedColor(), // compositor delivery => the compositor tints, not the worker
            compositorDelivery: compositorDelivery || undefined
        } : undefined;
        const transfer = (offscreen === null || offscreen === void 0 ? void 0 : offscreen.canvases.length) ? offscreen.canvases.slice() : undefined;
        this.offscreenCanvases = undefined;
        return this.sendQuery('loadFromData', {
            blob: data,
            wasmUrl,
            width: this.width,
            height: this.height,
            toneIndex: this.toneIndex,
            raw: this.raw,
            offscreen
        }, transfer).then(({frameCount, fps}) => {
            if(this.destroyed) {
                return;
            }
            return this.onLoad(frameCount, fps);
        }).catch((err) => {
            if(this.offscreen && !this.offscreenLoadFailed && !this.destroyed) {
                // belt: retry once in legacy mode with fresh canvases (safe - nothing is DOM-appended before firstFrame)
                console.error('offscreen loadFromData error, retrying legacy:', err, this);
                this.offscreenLoadFailed = true;
                this.sendQuery('destroy');
                if(this.offscreenViaCompositor) {
                    compositorMessagePort.invokeCompositorVoid('detachSticker', {reqId: this.reqId});
                    this.offscreenViaCompositor = false;
                }
                const previousReqId = this.reqId;
                this.reqId = lottieMessagePort.getNextTaskId();
                this.dispatchEvent('reqIdChanged', {previousReqId, reqId: this.reqId}); // keep lottieLoader.players re-keyed to the new id
                this.offscreen = false;
                this.canvas = this.createCanvases(this.pixelRatio);
                this.initLegacySurfaces();
                return this.loadFromData(data, wasmUrl);
            }
            if(!isLottieTeardownError(err)) {
                console.error(err, data, this);
            }
            throw err;
        });
    }
    get curFrame() {
        return this.freeRunning ? this.estimateFreeRunFrame() : this._curFrame;
    }
    set curFrame(frame) {
        this.downgradeFreeRun(); // an external frame write needs the UI clock back
        this._curFrame = frame;
    }
    addEventListener(name, callback, options) {
        super.addEventListener(name, callback, options);
        // live trigger: an external enterFrame consumer needs the UI clock back
        if(name === 'enterFrame' && this.freeRunning && callback !== this.frameListener) {
            this.downgradeFreeRun();
        }
    }
    hasExternalEnterFrameListeners() {
        const listeners = this.listeners.enterFrame;
        if(!listeners) {
            return false;
        }
        for(const listener of listeners) {
            if(listener.callback !== this.frameListener) {
                return true;
            }
        }
        return false;
    }
    canFreeRun() {
        return !!this.offscreen &&
            !this.freeRunBarred &&
            typeof this.loop === 'boolean' && // boolean loops free-run in the worker (true = wrap, false = stop at the bound); a numeric loop now terminates after its count, so it stays on the UI clock where onLap does the counting
            this.renderedFirstFrame &&
            !this.hasExternalEnterFrameListeners();
    }
    // the worker clock died on an error - downgrade to command mode (fully functional,
    // one void postMessage per frame) and never re-engage this player
    onFreeRunStopped(curFrame, error) {
        if(!this.freeRunning || this.destroyed) {
            return;
        }
        console.error('Lottie free-run stopped, falling back to command mode:', error, this);
        this.freeRunBarred = true;
        this.freeRunning = false;
        this.freeRunEpoch = undefined;
        this._curFrame = curFrame;
        if(!this.paused) {
            this.setMainLoop();
        }
    }
    // the worker clock reached the end of a play-once animation - settle into the same
    // paused, end-of-play state command mode lands in via onLap's !loop branch
    onFreeRunEnded(curFrame) {
        if(!this.freeRunning || this.destroyed) {
            return;
        }
        this.freeRunning = false;
        this.freeRunEpoch = undefined;
        this._curFrame = curFrame;
        ++this.playedTimes;
        this.autoplay = false; // mirror command-mode end-of-play (mainLoop's `!canContinue` branch): a
        // finished play-once must not stay autoplay, or animationIntersector re-plays it on every
        // scroll/visibility tick (paused && autoplay && visible → safePlay) → re-engage/end churn
        this.pause(false); // freeRunning already cleared, so downgradeFreeRun no-ops
        this.clearCacheWhenSafe();
        this.dispatchEvent('complete');
    }
    estimateFreeRunFrame() {
        const epoch = this.freeRunEpoch;
        if(!epoch || !this.frInterval) {
            return this._curFrame;
        }
        const ticks = (Date.now() - epoch.time) / this.frInterval | 0;
        const {skipDelta, minFrame, maxFrame} = this;
        if(!(maxFrame >= minFrame) || !(skipDelta > 0)) {
            return epoch.frame;
        }
        // mirror the worker's lap arithmetic exactly (advance by skipDelta, snap to the
        // opposite bound when exceeding) - a plain modulo drifts when skipDelta doesn't
        // divide the range
        const forwards = this.direction === 1;
        const ticksToWrap = Math.floor((forwards ? maxFrame - epoch.frame : epoch.frame - minFrame) / skipDelta) + 1;
        if(ticks < ticksToWrap) {
            return epoch.frame + ticks * skipDelta * this.direction;
        }
        if(!this.loop) { // play-once parks at the far bound; truthy loops (incl. numeric) wrap
            return forwards ? maxFrame : minFrame;
        }
        const lapTicks = Math.floor((maxFrame - minFrame) / skipDelta) + 1;
        const offset = ((ticks - ticksToWrap) % lapTicks) * skipDelta;
        return forwards ? minFrame + offset : maxFrame - offset;
    }
    engageFreeRun() {
        const frame = this._curFrame = this.curFrame; // collapses the estimate when re-engaging
        this.freeRunning = true;
        this.freeRunEpoch = {frame, time: Date.now()};
        this.sendQueryVoid('playFreeRun', {
            curFrame: frame,
            frInterval: this.frInterval,
            skipDelta: this.skipDelta,
            direction: this.direction,
            minFrame: this.minFrame,
            maxFrame: this.maxFrame,
            loop: !!this.loop // only booleans free-run (canFreeRun gate): true (infinite) wraps in the worker, false (play-once) ends at the bound - mirrors command mode's `loop ? min : max`
        });
    }
    downgradeFreeRun() {
        if(!this.freeRunning) {
            return;
        }
        const estimated = this._curFrame = this.estimateFreeRunFrame();
        this.freeRunning = false;
        if(this.destroyed) {
            return; // the destroy query tears the worker clock down
        }
        this.sendQuery('pauseFreeRun').then((result) => {
            if(this.destroyed || this.freeRunning) {
                return;
            }
            if((result === null || result === void 0 ? void 0 : result.curFrame) !== undefined && this._curFrame === estimated) {
                this._curFrame = result.curFrame; // exact reconcile unless something moved the frame meanwhile
            }
            if(!this.paused) {
                this.setMainLoop(); // resume command mode from the reconciled frame
            }
        });
    }
    updateFreeRunParams() {
        this._curFrame = this.estimateFreeRunFrame(); // estimate under the OLD cadence first
        this.frInterval = 1000 / this.fps / this.speed * this.skipDelta;
        this.freeRunEpoch = {frame: this._curFrame, time: Date.now()};
        this.sendQueryVoid('updateFreeRun', {
            frInterval: this.frInterval,
            direction: this.direction,
            minFrame: this.minFrame,
            maxFrame: this.maxFrame
        });
    }
    onPlaybackParamsMutated() {
        if(this.freeRunning && this.loop !== true) {
            this.downgradeFreeRun();
        }
    }
    play() {
        if(!this.paused) {
            return;
        }
        delete this.listenerResults.complete;
        this.pendingComplete = false;
        this.paused = false;
        this.setMainLoop();
    }
    pause(clearPendingRAF = true) {
        if(this.paused) {
            return;
        }
        this.paused = true;
        this.downgradeFreeRun(); // no-op unless free-running; freezes the estimate + exact reconcile on ack
        if(clearPendingRAF) {
            this.pendingComplete = false;
            clearTimeout(this.rafId);
            this.rafId = undefined;
        }
        // window.cancelAnimationFrame(this.rafId);
    }
    resetCurrentFrame() {
        var _a;
        return this.curFrame = (_a = this.initFrame) !== null && _a !== void 0 ? _a : (this.direction === 1 ? this.minFrame : this.maxFrame);
    }
    stop(renderFirstFrame = true) {
        delete this.listenerResults.complete;
        this.pendingComplete = false;
        this.pause();
        const curFrame = this.resetCurrentFrame();
        if(renderFirstFrame) {
            this.requestFrame(curFrame);
            // this.sendQuery('renderFrame', this.curFrame);
        }
    }
    restart() {
        this.stop(false);
        this.play();
    }
    playOrRestart() {
        if(!this.paused) {
            return;
        }
        if(this.curFrame === this.maxFrame) {
            this.restart();
        }
        else {
            this.play();
        }
    }
    setSpeed(speed) {
        if(this.speed === speed) {
            return;
        }
        this.speed = speed;
        if(this.freeRunning) {
            this.updateFreeRunParams();
            return;
        }
        if(!this.paused) {
            this.setMainLoop();
        }
    }
    setDirection(direction) {
        if(this.direction === direction) {
            return;
        }
        this.direction = direction;
        if(this.freeRunning) {
            this.updateFreeRunParams();
            return;
        }
        if(!this.paused) {
            this.setMainLoop();
        }
    }
    remove() {
        if(this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.pause();
        this.sendQuery('destroy');
        if(this.offscreenViaCompositor) {
            compositorMessagePort.invokeCompositorVoid('detachSticker', {reqId: this.reqId});
        }
        if(this.cacheName && !this.offscreen)
            LottiePlayer.CACHE.releaseCache(this.cacheName);
        this.dispatchEvent('destroy');
        this.cleanup();
    }
    applyColor(context) {
        applyColorOnContext(context, this.color || customProperties.getPropertyAsColor(resolveValue(this.textColor)), 0, 0, this.width, this.height);
    }
    applyColorForAllContexts() {
        if(!this.color && !this.textColor) {
            return;
        }
        if(this.offscreen) {
            this.sendColorToWorker(true);
            return;
        }
        this.contexts.forEach((context) => {
            this.applyColor(context);
        });
    }
    dispatchFramePainted(frameNo) {
        this.dispatchEvent('enterFrame', frameNo);
        if(this.pendingComplete && frameNo === (this.direction === 1 ? this.maxFrame : this.minFrame)) {
            this.pendingComplete = false;
            this.dispatchEvent('complete');
        }
    }
    renderFrame2(frame, frameNo) {
        /* this.setListenerResult('enterFrame', frameNo);
        return; */
        if(this.offscreen === 'emoji' || this.offscreenViaCompositor) {
            // the compositor paints on frame arrival; this event is just for listeners (autoplay, etc.)
            this.renderedFirstFrame = true;
            this.dispatchFramePainted(frameNo);
            return;
        }
        if(this.offscreen) {
            if(!this.renderedFirstFrame) {
                this.renderedFirstFrame = true;
                this.sendQuery('presentFrame', {frameNo}).then(() => {
                    if(this.destroyed) {
                        return;
                    }
                    this.dispatchFramePainted(frameNo);
                }).catch((err) => this.fail(err));
            }
            else {
                this.sendQueryVoid('presentFrame', {frameNo});
                this.dispatchFramePainted(frameNo);
            }
            return;
        }
        let cachedSource;
        try {
            if(frame instanceof Uint8ClampedArray) {
                this.imageData.data.set(frame);
            }
            // this.context.putImageData(new ImageData(frame, this.width, this.height), 0, 0);
            this.contexts.forEach((context, idx) => {
                cachedSource = this.cache.framesNew.get(frameNo);
                if(!(frame instanceof Uint8ClampedArray)) {
                    cachedSource = frame;
                }
                else if(idx > 0) {
                    cachedSource = this.canvas[0];
                }
                if(!cachedSource) {
                    const c = document.createElement('canvas');
                    c.width = context.canvas.width;
                    c.height = context.canvas.height;
                    c.getContext('2d').putImageData(this.imageData, 0, 0);
                    this.cache.framesNew.set(frameNo, c);
                    cachedSource = c;
                }
                if(this.overrideRender && this.renderedFirstFrame) {
                    this.overrideRender(cachedSource || this.imageData);
                }
                else if(cachedSource) {
                    context.clearRect(0, 0, cachedSource.width, cachedSource.height);
                    context.drawImage(cachedSource, 0, 0);
                }
                else {
                    context.putImageData(this.imageData, 0, 0);
                }
                if(this.color || this.textColor) {
                    this.applyColor(context);
                }
                if(!this.renderedFirstFrame) {
                    this.renderedFirstFrame = true;
                }
            });
            this.dispatchFramePainted(frameNo);
        }
        catch(err) {
            console.error('LottiePlayer renderFrame error:', err /* , frame */, this, cachedSource);
            this.autoplay = false;
            this.pause();
            this.fail(err);
        }
    }
    renderFrame(frame, frameNo) {
        const canCacheFrame = this.cachingDelta && (frameNo % this.cachingDelta || !frameNo);
        if(canCacheFrame) {
            if(frame instanceof Uint8ClampedArray && !this.cache.frames.has(frameNo)) {
                this.cache.frames.set(frameNo, new Uint8ClampedArray(frame)); // frame;
            }
            else if(IS_IMAGE_BITMAP_SUPPORTED && frame instanceof ImageBitmap && !this.cache.framesNew.has(frameNo)) {
                this.cache.framesNew.set(frameNo, frame);
            }
        }
        /* if(!this.listenerResults.hasOwnProperty('cached')) {
          this.setListenerResult('enterFrame', frameNo);
          if(frameNo === (this.frameCount - 1)) {
            this.setListenerResult('cached');
          }

          return;
        } */
        if(this.frInterval && this.frThen !== undefined) {
            const now = Date.now(), delta = now - this.frThen;
            if(delta < 0) {
                const timeout = Math.min(-delta, this.frInterval);
                if(this.rafId)
                    clearTimeout(this.rafId);
                const rafId = this.rafId = window.setTimeout(() => {
                    this.renderFrame2(frame, frameNo);
                    if(this.clearCacheOnRafId === rafId) {
                        this.clearCacheOnRafId = undefined;
                        this.clearCache();
                    }
                }, timeout);
                // await new Promise((resolve) => setTimeout(resolve, -delta % this.frInterval));
                return;
            }
        }
        this.renderFrame2(frame, frameNo);
    }
    requestFrame(frameNo) {
        if(this.offscreen) {
            this.sendQuery('renderFrame', {frameNo}).then(({frameNo}) => {
                if(this.destroyed) {
                    return;
                }
                this.renderFrame(undefined, frameNo);
            }).catch((err) => this.fail(err));
            return;
        }
        const frame = this.cache.frames.get(frameNo);
        const frameNew = this.cache.framesNew.get(frameNo);
        if(frameNew) {
            this.renderFrame(frameNew, frameNo);
        }
        else if(frame) {
            this.renderFrame(frame, frameNo);
        }
        else {
            if(this.clamped && !this.clamped.length) { // fix detached
                this.clamped = new Uint8ClampedArray(this.width * this.height * 4);
            }
            this.sendQuery('renderFrame', {frameNo}, this.clamped ? [this.clamped.buffer] : undefined)
                .then(({frame, frameNo}) => {
                if(this.destroyed) {
                    return;
                }
                if(this.clamped !== undefined && frame instanceof Uint8ClampedArray) {
                    this.clamped = frame;
                }
                this.renderFrame(frame, frameNo);
            }).catch((err) => this.fail(err));
        }
    }
    onLap(lapsCompleted = 1) {
        this.playedTimes += lapsCompleted;
        if(typeof (this.loop) === 'number' && this.playedTimes >= this.loop) {
            this.loop =
                this.autoplay =
                    this._loop =
                        this._autoplay =
                            false;
        }
        if(!this.loop) {
            this.pendingComplete = true;
            this.pause(false);
            this.clearCacheWhenSafe();
            return false;
        }
        return true;
    }
    advanceMainLoop(steps = 1) {
        const {skipDelta, minFrame, maxFrame, direction, loop, playedTimes} = this;
        const {frame, lapsCompleted, ended} = computeWallClockFrameAdvance({
            curFrame: this.curFrame,
            minFrame,
            maxFrame,
            skipDelta,
            direction,
            loop,
            playedTimes,
            steps
        });
        let keepLooping = !ended;
        if(lapsCompleted > 0) {
            keepLooping = this.onLap(lapsCompleted);
        }
        this.requestFrame(this.curFrame = frame);
        return keepLooping;
    }
    mainLoopForwards(steps = 1) {
        return this.advanceMainLoop(steps);
    }
    mainLoopBackwards(steps = 1) {
        return this.advanceMainLoop(steps);
    }
    setMainLoop() {
        // window.cancelAnimationFrame(this.rafId);
        clearTimeout(this.rafId);
        this.rafId = undefined;
        this.frInterval = 1000 / this.fps / this.speed * this.skipDelta;
        this.frThen = undefined;
        if(!this.paused && this.canFreeRun()) {
            this.engageFreeRun(); // the worker self-clocks - the frameListener chain stays idle, zero per-frame messages
            return;
        }
        // console.trace('setMainLoop', this.frInterval, this.direction, this, JSON.stringify(this.listenerResults), this.listenerResults);
        const method = (this.direction === 1 ? this.mainLoopForwards : this.mainLoopBackwards).bind(this);
        this.currentMethod = method;
        // this.frameListener && this.removeListener('enterFrame', this.frameListener);
        // setTimeout(() => {
        // this.addListener('enterFrame', this.frameListener);
        // }, 0);
        if(this.frameListener) {
            const lastResult = this.listenerResults.enterFrame;
            if(lastResult !== undefined) {
                this.frameListener(this.curFrame);
            }
        }
        // this.mainLoop(method);
        // this.r(method);
        // method();
    }
    playPart(options) {
        this.pause();
        const {from, to, callback} = options;
        this.curFrame = from - 1;
        return this.playToFrame({
            frame: to,
            direction: to > from ? 1 : -1,
            callback
        });
    }
    playToFrame(options) {
        this.pause();
        const {frame, speed, callback, direction} = options;
        this.setDirection(direction === undefined ? this.curFrame > frame ? -1 : 1 : direction);
        speed !== undefined && this.setSpeed(speed);
        const bounds = [this.curFrame, frame];
        if(this.direction === -1)
            bounds.reverse();
        this.loop = false;
        this.setMinMax(bounds[0], bounds[1]);
        if(this.playToFrameOnFrameCallback) {
            this.removeEventListener('enterFrame', this.playToFrameOnFrameCallback);
        }
        if(callback) {
            this.playToFrameOnFrameCallback = (frameNo) => {
                if(frameNo === frame) {
                    this.removeEventListener('enterFrame', this.playToFrameOnFrameCallback);
                    callback();
                }
            };
            this.addEventListener('enterFrame', this.playToFrameOnFrameCallback);
        }
        this.play();
    }
    setColor(color, renderIfPaused) {
        if(typeof (color) === 'string') {
            this.textColor = color;
        }
        else {
            this.color = color;
        }
        if(this.offscreen) { // a playing player picks the new color up at the next present; a paused one re-tints
            this.sendColorToWorker(renderIfPaused && this.paused);
            return;
        }
        if(renderIfPaused && this.paused) {
            this.applyColorForAllContexts();
            // this.renderFrame2(this.imageData?.data, this.curFrame);
        }
    }
    setMinMax(minFrame = 0, maxFrame = this.frameCount - 1) {
        this.minFrame = minFrame;
        this.maxFrame = maxFrame;
    }
    async onLoad(frameCount, fps) {
        this.frameCount = frameCount;
        this.fps = fps;
        this.setMinMax();
        if(this.initFrame !== undefined) {
            this.initFrame = clamp(this.initFrame, this.minFrame, this.maxFrame);
        }
        const curFrame = this.resetCurrentFrame();
        // * Handle 30fps stickers if 30fps set
        if(this.fps < 60 && this.skipDelta !== 1) {
            const diff = 60 / fps;
            this.skipDelta = this.skipDelta / diff | 0;
        }
        this.frInterval = 1000 / this.fps / this.speed * this.skipDelta;
        this.frThen = undefined;
        // this.sendQuery('renderFrame', 0);
        // Кешировать сразу не получится, рендер стикера (тайгер) занимает 519мс,
        // если рендерить 75% с получением каждого кадра из воркера, будет 475мс, т.е. при 100% было бы 593мс, потеря на передаче 84мс.
        /* console.time('cache' + this.reqId);
        for(let i = 0; i < frameCount; ++i) {
          //if(this.removed) return;

          if(i % 4) {
            await new Promise((resolve) => {
              delete this.listenerResults.enterFrame;
              this.addListener('enterFrame', resolve, true);
              this.requestFrame(i);
            });
          }
        }

        console.timeEnd('cache' + this.reqId); */
        // console.log('cached');
        /* this.el.innerHTML = '';
        this.el.append(this.canvas);
        return; */
        !this.skipFirstFrameRendering && this.requestFrame(curFrame);
        this.dispatchEvent('ready');
        this.addEventListener('enterFrame', () => {
            var _a;
            // append the canvas BEFORE firstFrame so its listeners (e.g. sticker appearance)
            // see it attached and can re-present / retire the thumb without racing the mount
            if(this.canvas[0] && !this.canvas[0].parentNode && ((_a = this.el) === null || _a === void 0 ? void 0 : _a[0]) && !this.overrideRender) {
                this.el.forEach((container, idx) => container.append(this.canvas[idx]));
                this.nudgePresent(); // the pre-append commit can be lost - re-present now that the placeholder is in the DOM
            }
            this.dispatchEvent('firstFrame');
            // console.log('enterFrame firstFrame');
            // let lastTime = this.frThen;
            this.frameListener = () => {
                if(this.paused || this.freeRunning || !this.currentMethod) { // freeRunning: a stale in-flight ack must not re-ignite the chain
                    return;
                }
                // deterministic upgrade point: on initial playback setMainLoop always runs while
                // canFreeRun() is still false (first frame not acked, or the onLoad once-handler
                // still registered) - by the second enterFrame both have cleared, so eligible
                // players leave command mode here instead of waiting for a pause/play cycle
                if(this.canFreeRun()) {
                    this.engageFreeRun();
                    return;
                }
                const time = Date.now();
                let steps = 1;
                if(this.frThen !== undefined && this.frInterval > 0) {
                    const lag = time - this.frThen;
                    if(lag >= this.frInterval) {
                        steps = 1 + Math.floor(lag / this.frInterval);
                    }
                    this.frThen += steps * this.frInterval;
                }
                else {
                    this.frThen = time + this.frInterval;
                }
                const canContinue = this.currentMethod(steps);
                if(!canContinue && !this.loop && this.autoplay) {
                    this.autoplay = false;
                }
            };
            this.addEventListener('enterFrame', this.frameListener);
            // setInterval(this.frameListener, this.frInterval);
            // ! fix autoplaying since there will be no animationIntersector for it
            if(this.group === 'none' && this.autoplay) {
                this.play();
            }
        }, {once: true});
    }
}
LottiePlayer.CACHE = framesCache;
export default LottiePlayer;
