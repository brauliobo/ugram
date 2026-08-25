var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import deferredPromise from '@helpers/cancellablePromise';
import appDownloadManager from '@lib/appDownloadManager';
import lottieLoader from '@lib/lottie/lottieLoader';
export default class LottieStickerFrameByFrameRenderer {
    constructor() {
        this.frameCount = 0;
        this.destroyed = false;
    }
    init(doc, size) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const blob = yield appDownloadManager.downloadMedia({
                media: doc
            });
            if (this.destroyed)
                return;
            const container = (this.container = document.createElement('div'));
            container.style.width = size + 'px';
            container.style.height = size + 'px';
            container.style.position = 'absolute';
            container.style.opacity = '0';
            container.style.pointerEvents = 'none';
            document.body.append(container);
            try {
                const animation = (this.animation = yield lottieLoader.loadAnimationWorker({
                    container: container,
                    autoplay: false,
                    animationData: blob,
                    width: size,
                    height: size,
                    name: 'doc' + doc.id,
                    noOffscreen: true, // getRenderedFrame() reads animation.canvas[0] synchronously
                    skipFirstFrameRendering: true // renderFrame() drives every frame; avoid a stale automatic frame 0
                }));
                if (this.destroyed) {
                    animation.remove();
                    return;
                }
                animation.addEventListener('enterFrame', () => {
                    var _a;
                    (_a = this.currentDeferredFrame) === null || _a === void 0 ? void 0 : _a.resolve();
                });
                animation.addEventListener('error', (error) => {
                    var _a;
                    (_a = this.currentDeferredFrame) === null || _a === void 0 ? void 0 : _a.reject(error);
                });
                yield animation.loadPromise;
                if (this.destroyed)
                    return;
                if (animation.hasFailed) {
                    throw animation.error;
                }
                this.frameCount = animation.maxFrame + 1;
            }
            catch (err) {
                (_a = this.animation) === null || _a === void 0 ? void 0 : _a.remove();
                container.remove();
                throw err;
            }
        });
    }
    getTotalFrames() {
        return this.frameCount;
    }
    getRatio() {
        return 1 / 1;
    }
    renderFrame(frame) {
        return __awaiter(this, void 0, void 0, function* () {
            this.currentDeferredFrame = deferredPromise();
            if (this.animation.hasFailed) {
                this.currentDeferredFrame.reject(this.animation.error);
            }
            else {
                this.animation.requestFrame(frame);
            }
            yield this.currentDeferredFrame;
        });
    }
    getRenderedFrame() {
        return this.animation.canvas[0];
    }
    destroy() {
        var _a, _b;
        this.destroyed = true;
        (_a = this.currentDeferredFrame) === null || _a === void 0 ? void 0 : _a.resolve();
        (_b = this.container) === null || _b === void 0 ? void 0 : _b.remove();
        this.animation === null || this.animation === void 0 ? void 0 : this.animation.remove();
    }
}
