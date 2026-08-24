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
import { ObjectURLScope } from '@helpers/objectUrl';
import appDownloadManager from '@lib/appDownloadManager';
export default class ImageStickerFrameByFrameRenderer {
    constructor() {
        this.objectURLs = new ObjectURLScope();
        this.destroyed = false;
    }
    init(doc) {
        return __awaiter(this, void 0, void 0, function* () {
            const blob = yield appDownloadManager.downloadMedia({
                media: doc
            });
            if (this.destroyed)
                return;
            const image = (this.image = new Image());
            image.src = this.objectURLs.create(blob);
            const deferred = deferredPromise();
            image.addEventListener('load', () => {
                deferred.resolve();
            });
            yield deferred;
        });
    }
    getTotalFrames() {
        return 1;
    }
    getRatio() {
        return this.image.naturalWidth / this.image.naturalHeight;
    }
    renderFrame() {
        return __awaiter(this, void 0, void 0, function* () { });
    }
    getRenderedFrame() {
        return this.image;
    }
    destroy() {
        this.destroyed = true;
        this.objectURLs.dispose();
        this.image = null;
    }
}
