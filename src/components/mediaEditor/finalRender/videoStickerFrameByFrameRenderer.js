import deferredPromise from '@helpers/cancellablePromise';
import appDownloadManager from '@lib/appDownloadManager';
import { getMiddleware } from '@helpers/middleware';
import createVideo from '@helpers/dom/createVideo';
import onMediaLoad from '@helpers/onMediaLoad';
import { ObjectURLScope } from '@helpers/objectUrl';
import handleVideoLeak from '@helpers/dom/handleVideoLeak';
import { IS_FIREFOX } from '@environment/userAgent';
import { delay } from '@components/mediaEditor/utils';
import { FRAMES_PER_SECOND } from '@components/mediaEditor/finalRender/constants';
export default class VideoStickerFrameByFrameRenderer {
    constructor() {
        this.duration = 0;
        this.middleware = getMiddleware();
        this.objectURLs = new ObjectURLScope();
        this.destroyed = false;
    }
    async init(doc) {
            const blob = await appDownloadManager.downloadMedia({
                media: doc
            });
            if (this.destroyed)
                return;
            const video = (this.video = createVideo({ middleware: this.middleware.get() }));
            video.src = this.objectURLs.create(blob);
            // video.autoplay = true;
            video.controls = false;
            video.muted = true;
            // video.loop = true;
            video.preload = 'auto';
            const promise = onMediaLoad(video);
            await handleVideoLeak(video, promise);
            if (this.destroyed)
                return;
            await delay(100); // Necessary
            if (this.destroyed)
                return;
            this.duration = video.duration;
            video.addEventListener('seeked', () => {
                var _a;
                (_a = this.currentDeferredFrame) === null || _a === void 0 ? void 0 : _a.resolve();
            });
    }
    getTotalFrames() {
        return IS_FIREFOX ? 1 : Math.max(1, Math.floor(this.duration * FRAMES_PER_SECOND));
    }
    async renderFrame(frame) {
            if (IS_FIREFOX)
                return;
            this.currentDeferredFrame = deferredPromise();
            this.video.currentTime = (1 / FRAMES_PER_SECOND) * frame;
            await this.currentDeferredFrame;
    }
    getRatio() {
        return this.video.videoWidth / this.video.videoHeight;
    }
    getRenderedFrame() {
        return this.video;
    }
    destroy() {
        var _a;
        this.destroyed = true;
        (_a = this.currentDeferredFrame) === null || _a === void 0 ? void 0 : _a.resolve();
        this.middleware.destroy();
        this.objectURLs.dispose();
        this.video = null;
    }
}
