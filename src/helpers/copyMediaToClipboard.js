import IMAGE_MIME_TYPES_SUPPORTED from '@environment/imageMimeTypesSupport';
import { getAppWindow } from '@helpers/appWindow';
import canvasToBlob from '@helpers/canvas/canvasToBlob';
import { canWriteClipboardItem, writeClipboardItem } from '@helpers/clipboard';
import appDownloadManager from '@lib/appDownloadManager';
import backend from '@backend';
const CLIPBOARD_MIME_TYPE = 'image/png';
export function canCopyMediaToClipboard(media) {
    if (!media || (!backend.model.media.isPhoto(media) &&
        (!backend.model.media.isDocument(media) || !IMAGE_MIME_TYPES_SUPPORTED.has(backend.model.media.mimeType(media))))) {
        return false;
    }
    return canWriteClipboardItem(CLIPBOARD_MIME_TYPE);
}
function downloadFullSizeMedia(media) {
    return appDownloadManager.downloadMedia({
        media,
        thumb: backend.model.media.isPhoto(media) ? backend.model.media.choosePhotoSize(media, Infinity, Infinity) : undefined
    });
}
async function convertToPng(blob) {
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
        const bitmap = await appWindow.createImageBitmap(blob);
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
            await image.decode();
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
        return await canvasToBlob(canvas, CLIPBOARD_MIME_TYPE);
    }
    finally {
        cleanup();
    }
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
