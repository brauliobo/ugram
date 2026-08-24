var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import mediaSizes from '@helpers/mediaSizes';
import animationIntersector from '@components/animationIntersector';
import LazyLoadQueueRepeat from '@components/lazyLoadQueueRepeat';
import wrapSticker from '@components/wrappers/sticker';
import safeAssign from '@helpers/object/safeAssign';
import { getMiddleware } from '@helpers/middleware';
import noop from '@helpers/noop';
export default class SuperStickerRenderer {
    constructor(options) {
        var _a;
        this.animated = new Set();
        this.checkAnimationContainer = (element, visible) => {
            // console.error('checkAnimationContainer', div, visible);
            const players = animationIntersector.getAnimations(element);
            players.forEach((player) => {
                if (!visible) {
                    animationIntersector.removeAnimation(player);
                }
                else {
                    animationIntersector.checkAnimation(player, false);
                }
            });
        };
        this.rendererByElement = new WeakMap();
        this.processVisible = (element) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            const docId = element.dataset.docId;
            const doc = yield this.managers.appDocsManager.getDoc(docId);
            const size = mediaSizes.active.esgSticker.width;
            (_a = element.middlewareHelper) !== null && _a !== void 0 ? _a : (element.middlewareHelper = getMiddleware());
            element.middlewareHelper.clean();
            // console.log('processVisibleDiv:', element);
            const promise = wrapSticker(Object.assign({ doc, div: element, width: size, height: size, lazyLoadQueue: null, group: this.group, onlyThumb: false, play: true, loop: true, withLock: this.withLock, middleware: element.middlewareHelper.get() }, (this.visibleRenderOptions || {}))).then(({ render }) => render);
            promise.then(() => {
                // clearTimeout(timeout);
                this.checkAnimationContainer(element, this.lazyLoadQueue.intersector.isVisible(element));
            }, noop);
            if (this.playOnHover) {
                promise.then(renderer => {
                    this.rendererByElement.set(element, renderer);
                });
            }
            /* let timeout = window.setTimeout(() => {
              console.error('processVisibleDiv timeout', div, doc);
            }, 1e3); */
            return promise;
        });
        this.processInvisible = (element) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            const docId = element.dataset.docId;
            const doc = yield this.managers.appDocsManager.getDoc(docId);
            // the await above is a real worker round-trip - the cell may be back on
            // screen; demolishing it now would yank a live canvas (visible blink).
            // Bail and leave the old player alive - the visible flip that brought the
            // cell back already queued processVisible, which cleans and re-wraps. The
            // dropdown 'closed' sweep clears visibility synchronously before these
            // continuations run, so it still demolishes hidden cells.
            if (this.lazyLoadQueue.intersector.isVisible(element)) {
                return;
            }
            // console.log('STICKER INvisible:', /* div,  */docId);
            this.checkAnimationContainer(element, false);
            (_a = element.middlewareHelper) === null || _a === void 0 ? void 0 : _a.clean();
            // no replaceChildren - the thumb re-wrap adopts the dead canvas (pixels
            // retained) as its bottom layer and retires it only under the decoded
            // preview img (replacePreviousMedia), so a mis-timed demolition can never
            // produce an empty/silhouette frame
            this.renderSticker(doc, element);
        });
        (_a = options.withLock) !== null && _a !== void 0 ? _a : (options.withLock = true);
        safeAssign(this, options);
        this.lazyLoadQueue = new LazyLoadQueueRepeat(undefined, ({ target, visible }) => {
            if (!visible) {
                this.processInvisible(target);
            }
        }, this.intersectionObserverInit);
    }
    clear() {
        this.lazyLoadQueue.clear();
        this.animated.forEach((element) => {
            var _a;
            (_a = element.middlewareHelper) === null || _a === void 0 ? void 0 : _a.destroy();
        });
        this.animated.clear();
    }
    destroy() {
        this.clear();
    }
    renderSticker(doc, element, loadPromises, middleware) {
        var _a;
        if (!element) {
            element = document.createElement('div');
            element.classList.add('grid-item', 'super-sticker');
            element.dataset.docId = '' + doc.id;
            if (doc.animated) {
                this.observeAnimated(element);
            }
        }
        (_a = element.middlewareHelper) !== null && _a !== void 0 ? _a : (element.middlewareHelper = middleware ? middleware.create() : getMiddleware());
        // * This will wrap only a thumb
        /* !doc.animated &&  */ wrapSticker(Object.assign({ doc, div: element, lazyLoadQueue: this.regularLazyLoadQueue, group: this.group, onlyThumb: doc.animated, loadPromises, middleware: element.middlewareHelper.get() }, (doc.animated ? {} : this.visibleRenderOptions || {})));
        if (this.playOnHover) {
            element.addEventListener('mouseenter', () => {
                const renderer = this.rendererByElement.get(element);
                if (renderer && 'playOrRestart' in renderer) {
                    renderer.playOrRestart();
                }
            });
        }
        return element;
    }
    observeAnimated(element) {
        this.animated.add(element);
        this.lazyLoadQueue.observe({
            div: element,
            load: this.processVisible
        });
    }
    unobserveAnimated(element) {
        var _a;
        (_a = element.middlewareHelper) === null || _a === void 0 ? void 0 : _a.destroy();
        this.animated.delete(element);
        this.lazyLoadQueue.delete({ div: element });
    }
    deleteSticker(element) {
        return this.unobserveAnimated(element);
    }
}
