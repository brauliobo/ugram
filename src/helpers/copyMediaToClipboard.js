var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import IMAGE_MIME_TYPES_SUPPORTED from '@environment/imageMimeTypesSupport';
import { getAppWindow } from '@helpers/appWindow';
import canvasToBlob from '@helpers/canvas/canvasToBlob';
import { canWriteClipboardItem, writeClipboardItem } from '@helpers/clipboard';
import appDownloadManager from '@lib/appDownloadManager';
const CLIPBOARD_MIME_TYPE = 'image/png';
export function canCopyMediaToClipboard(media) {
    if (!media || (media._ !== 'photo' &&
        (media._ !== 'document' || !IMAGE_MIME_TYPES_SUPPORTED.has(media.mime_type)))) {
        return false;
    }
    return canWriteClipboardItem(CLIPBOARD_MIME_TYPE);
}
function downloadFullSizeMedia(media) {
    return appDownloadManager.downloadMedia({
        media,
        thumb: media._ === 'photo' ? choosePhotoSize(media, Infinity, Infinity) : undefined
    });
}
function convertToPng(blob) {
    return __awaiter(this, void 0, void 0, function* () {
        if (blob.type === CLIPBOARD_MIME_TYPE) {
            return blob;
        }
        const appWindow = getAppWindow();
        const canvas = appWindow.document.createElement('canvas');
        const context = canvas.getContext('2d');
        let source;
        let width;
        let height;
        let cleanup;
        if (appWindow.createImageBitmap) {
            const bitmap = yield appWindow.createImageBitmap(blob);
            source = bitmap;
            width = bitmap.width;
            height = bitmap.height;
            cleanup = () => bitmap.close();
        }
        else {
            const image = appWindow.document.createElement('img');
            const URLConstructor = appWindow.URL;
            const url = URLConstructor.createObjectURL(blob);
            image.src = url;
            try {
                yield image.decode();
            }
            catch (error) {
                URLConstructor.revokeObjectURL(url);
                throw error;
            }
            source = image;
            width = image.naturalWidth;
            height = image.naturalHeight;
            cleanup = () => URLConstructor.revokeObjectURL(url);
        }
        canvas.width = width;
        canvas.height = height;
        try {
            context.drawImage(source, 0, 0);
            return yield canvasToBlob(canvas, CLIPBOARD_MIME_TYPE);
        }
        finally {
            cleanup();
        }
    });
}
export default function copyMediaToClipboard(media) {
    if (!canCopyMediaToClipboard(media)) {
        return Promise.reject(new Error('Media clipboard writing is not supported'));
    }
    const blobPromise = Promise.resolve()
        .then(() => downloadFullSizeMedia(media))
        .then(convertToPng);
    try {
        // The write itself must stay in the user-activation tick. ClipboardItem
        // accepts the pending full-size download and resolves it before committing.
        return writeClipboardItem({
            [CLIPBOARD_MIME_TYPE]: blobPromise
        });
    }
    catch (error) {
        void blobPromise.catch(() => { });
        return Promise.reject(error);
    }
}
