import { applyColorOnContext } from '@lib/lottie/lottiePlayer';
import {hostEvents, HOST_EVENTS} from '@/host';
import getStickerThumbKey from '@lib/storages/utils/thumbs/getStickerThumbKey';
import customProperties from '@helpers/dom/customProperties';
import backend from '@backend';
const savingLottiePreview = {};
export function isSavingLottiePreview(doc, toneIndex, width, height) {
    const key = getStickerThumbKey(doc.id, toneIndex);
    const saving = savingLottiePreview[key];
    return saving && saving.width >= width && saving.height >= height;
}
let sharedCanvas, sharedContext;
const createCanvas = () => {
    hostEvents.on(HOST_EVENTS.THEME_CHANGED, () => {
        backend.files.clearColoredStickerThumbs();
        for (const key in savingLottiePreview) {
            const [, toneIndex] = key.split('-');
            if (toneIndex && isNaN(+toneIndex)) {
                delete savingLottiePreview[key];
            }
        }
    });
    sharedCanvas = document.createElement('canvas');
    sharedContext = sharedCanvas.getContext('2d');
};
export async function saveLottiePreview(doc, canvas, toneIndex) {
    var arguments_1 = arguments;
    const key = getStickerThumbKey(doc.id, toneIndex);
    const { width, height } = canvas;
    if (isSavingLottiePreview(doc, toneIndex, width, height)) {
        return;
    }
    const saving = savingLottiePreview[key] = {
        width,
        height
    };
    const thumb = await backend.files.getStickerCachedThumb(doc.id, toneIndex);
    if (savingLottiePreview[key] !== saving) {
        return;
    }
    if (thumb && thumb.w >= width && thumb.h >= height) {
        return;
    }
    if (typeof (toneIndex) === 'string' || !(canvas instanceof HTMLCanvasElement)) {
        if (!sharedCanvas) {
            createCanvas();
        }
        sharedCanvas.width = width;
        sharedCanvas.height = height;
        sharedContext.drawImage(canvas, 0, 0, width, height);
        if (typeof (toneIndex) === 'string') {
            applyColorOnContext(sharedContext, customProperties.getProperty(toneIndex), 0, 0, width, height);
        }
        canvas = sharedCanvas;
    }
    const promise = new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob));
    });
    const blob = await promise;
    if (savingLottiePreview[key] !== saving) {
        return;
    }
    if (!blob) {
        console.error('trying to save sticker preview with no blob', arguments_1);
        debugger;
        return;
    }
    backend.files.saveStickerPreview(doc.id, blob, width, height, toneIndex);
}
export async function saveLottiePreviewFromPlayer(doc, player, toneIndex) {
    var _a;
    if (!player.offscreen) {
        return saveLottiePreview(doc, player.canvas[0], toneIndex);
    }
    if (isSavingLottiePreview(doc, toneIndex, player.width, player.height)) {
        return; // guard runs BEFORE the export - no bitmap ships when nothing needs saving
    }
    try {
        const { frame } = await player.exportFrame();
        await saveLottiePreview(doc, frame, toneIndex);
        (_a = frame.close) === null || _a === void 0 ? void 0 : _a.call(frame);
    }
    catch (err) {
        // degrade to no persisted thumb - same as today's pre-firstFrame state
        console.error('saveLottiePreviewFromPlayer: exportFrame failed', err, player);
    }
}
