import deferredPromise from '@helpers/cancellablePromise';
import { ObjectURLScope } from '@helpers/objectUrl';
import appDownloadManager from '@lib/appDownloadManager';
export default class ImageStickerFrameByFrameRenderer {
    constructor() {
        this.objectURLs = new ObjectURLScope();
        this.destroyed = false;
    }
    async init(doc) {
            const blob = await appDownloadManager.downloadMedia({
                media: doc
            });
            if (this.destroyed)
                return;
            const image = (this.image = new Image());
            image.src = this.objectURLs.create(blob);
            const deferred = (this.loadDeferred = deferredPromise());
            const onLoadEnd = () => {
                deferred.resolve();
            };
            image.addEventListener('load', onLoadEnd, { once: true });
            image.addEventListener('error', onLoadEnd, { once: true });
            await deferred;
            image.removeEventListener('load', onLoadEnd);
            image.removeEventListener('error', onLoadEnd);
            this.loadDeferred = undefined;
    }
    getTotalFrames() {
        return 1;
    }
    getRatio() {
        return this.image.naturalWidth / this.image.naturalHeight;
    }
    async renderFrame() {}
    getRenderedFrame() {
        return this.image;
    }
    destroy() {
        var _a;
        this.destroyed = true;
        (_a = this.loadDeferred) === null || _a === void 0 ? void 0 : _a.resolve();
        this.objectURLs.dispose();
        if (this.image)
            this.image.src = '';
        this.image = null;
    }
}
