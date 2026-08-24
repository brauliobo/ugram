var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import StickerType from '@config/stickerType';
import drawStickerLayer from '@components/mediaEditor/finalRender/drawStickerLayer';
import drawTextLayer from '@components/mediaEditor/finalRender/drawTextLayer';
export default function renderToImage(_a) {
    return __awaiter(this, arguments, void 0, function* ({ context, scaledLayers, ctx, imageCanvas, brushCanvas, resultCanvas }) {
        const { editorState: { stickersLayersInfo }, canImageResultInGIF, dontCreatePreview, imageType = 'image/jpeg', imageQuality } = context;
        ctx.drawImage(imageCanvas, 0, 0);
        ctx.drawImage(brushCanvas, 0, 0);
        scaledLayers.forEach((layer) => {
            var _a;
            if (layer.type === 'text')
                drawTextLayer(context, ctx, layer);
            if (layer.type === 'sticker' && (!canImageResultInGIF || ((_a = layer.sticker) === null || _a === void 0 ? void 0 : _a.sticker) === StickerType.Static)) {
                const { container } = stickersLayersInfo[layer.id];
                const stickerChild = container === null || container === void 0 ? void 0 : container.lastElementChild;
                let ratio;
                if (stickerChild instanceof HTMLImageElement) {
                    ratio = stickerChild.naturalWidth / stickerChild.naturalHeight;
                }
                else if (stickerChild instanceof HTMLVideoElement) {
                    ratio = stickerChild.videoWidth / stickerChild.videoHeight;
                }
                else if (stickerChild instanceof HTMLCanvasElement) {
                    ratio = stickerChild.width / stickerChild.height;
                }
                else {
                    return;
                }
                drawStickerLayer(context, ctx, layer, stickerChild, ratio);
            }
        });
        // Encode with the caller-supplied format/quality (defaults to JPEG at the
        // browser's default quality). NB canvas.toBlob() defaults to PNG, and a
        // large/detailed image as PNG is ~10MB → the server rejects it as a photo with
        // PHOTO_SAVE_FILE_INVALID; JPEG keeps it small. The caller (e.g. newMedia) decides
        // whether to compress further (heavy photo → lower quality) or stay near-lossless.
        const result = yield new Promise((resolve) => resultCanvas.toBlob(blob => resolve({
            blob,
            hasSound: false
        }), imageType, imageQuality));
        return {
            preview: dontCreatePreview ? undefined : result.blob,
            isVideo: false,
            getResult: () => result
        };
    });
}
