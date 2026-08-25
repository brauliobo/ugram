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
import { delay, snapToViewport } from '@components/mediaEditor/utils';
export default function spawnAnimatedPreview(_a) {
    return __awaiter(this, arguments, void 0, function* ({ session, cropOffset, scaledWidth, scaledHeight, previewBlob }) {
        const {runtime: {imageCanvas}, snapshot: {editor: {currentTab}}} = session;
        const isCropping = currentTab === 'crop';
        const bcr = imageCanvas.getBoundingClientRect();
        const animatedImg = new Image();
        const objectURLs = new ObjectURLScope();
        const url = objectURLs.create(previewBlob);
        animatedImg.src = url;
        animatedImg.style.position = 'fixed';
        const left = bcr.left + (isCropping ? cropOffset.left + cropOffset.width / 2 : bcr.width / 2), top = bcr.top + (isCropping ? cropOffset.top + cropOffset.height / 2 : bcr.height / 2);
        const [width, height] = snapToViewport(scaledWidth / scaledHeight, isCropping ? cropOffset.width : bcr.width, isCropping ? cropOffset.height : bcr.height);
        animatedImg.style.left = left + 'px';
        animatedImg.style.top = top + 'px';
        animatedImg.style.width = width + 'px';
        animatedImg.style.height = height + 'px';
        animatedImg.style.transform = 'translate(-50%, -50%)';
        animatedImg.style.objectFit = 'cover';
        animatedImg.style.zIndex = '1000';
        document.body.append(animatedImg);
        const deferred = deferredPromise();
        const onLoadEnd = () => {
            animatedImg.removeEventListener('load', onLoadEnd);
            animatedImg.removeEventListener('error', onLoadEnd);
            objectURLs.release(url);
            deferred.resolve();
        };
        animatedImg.addEventListener('load', onLoadEnd, { once: true });
        animatedImg.addEventListener('error', onLoadEnd, { once: true });
        yield Promise.race([delay(500), deferred]);
        return animatedImg;
    });
}
