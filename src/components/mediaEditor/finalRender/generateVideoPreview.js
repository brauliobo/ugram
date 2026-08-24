var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { unwrap } from 'solid-js/store';
import { useCropOffset } from '@components/mediaEditor/canvas/useCropOffset';
import useProcessPoint from '@components/mediaEditor/canvas/useProcessPoint';
import { useMediaEditorContext } from '@components/mediaEditor/context';
import { snapToViewport } from '@components/mediaEditor/utils';
import drawStickerLayer from '@components/mediaEditor/finalRender/drawStickerLayer';
import drawTextLayer from '@components/mediaEditor/finalRender/drawTextLayer';
export function generateVideoPreview(_a) {
    return __awaiter(this, arguments, void 0, function* ({ scaledWidth, scaledHeight }) {
        const context = useMediaEditorContext();
        const { editorState: { canvasSize: [cw, ch], imageCanvas, brushCanvas, currentTab, stickersLayersInfo, finalTransform: { scale } }, mediaState: { resizableLayers, rotation } } = context;
        const processPoint = useProcessPoint(false);
        const cropOffset = useCropOffset();
        const isCropping = currentTab === 'crop';
        const ratio = scaledWidth / scaledHeight;
        const [previewWidth, previewHeight] = snapToViewport(ratio, isCropping ? cropOffset().width : cw, isCropping ? cropOffset().height : ch);
        const mirrorCanvas = document.createElement('canvas');
        [mirrorCanvas.width, mirrorCanvas.height] = [cw, ch];
        const previewCanvas = document.createElement('canvas');
        [previewCanvas.width, previewCanvas.height] = [previewWidth, previewHeight];
        const previewCtx = previewCanvas.getContext('2d');
        const mirrorCtx = mirrorCanvas.getContext('2d');
        mirrorCtx.drawImage(imageCanvas, 0, 0, cw, ch);
        mirrorCtx.drawImage(brushCanvas, 0, 0, cw, ch);
        const processedLayers = unwrap(resizableLayers).map(layer => (Object.assign(Object.assign({}, layer), { position: processPoint(layer.position), rotation: layer.rotation + rotation, scale: layer.scale * scale, textInfo: layer.textInfo ? Object.assign(Object.assign({}, layer.textInfo), { size: layer.textInfo.size * layer.scale * scale }) : undefined })));
        processedLayers.forEach((layer) => {
            if (layer.type === 'text')
                drawTextLayer(context, mirrorCtx, layer, false);
            if (layer.type === 'sticker') {
                const { container } = stickersLayersInfo[layer.id];
                const stickerChild = container === null || container === void 0 ? void 0 : container.lastElementChild;
                let ratio;
                if (stickerChild instanceof HTMLImageElement)
                    ratio = stickerChild.naturalWidth / stickerChild.naturalHeight;
                else if (stickerChild instanceof HTMLCanvasElement)
                    ratio = 1;
                else if (stickerChild instanceof HTMLVideoElement)
                    ratio = stickerChild.videoWidth / stickerChild.videoHeight;
                else
                    return;
                drawStickerLayer(context, mirrorCtx, layer, stickerChild, ratio, false);
            }
        });
        if (isCropping) {
            previewCtx.drawImage(mirrorCanvas, cropOffset().left + (cropOffset().width - previewWidth) / 2, cropOffset().top + (cropOffset().height - previewHeight) / 2, previewWidth, previewHeight, 0, 0, previewWidth, previewHeight);
        }
        else {
            previewCtx.drawImage(mirrorCanvas, (cw - previewWidth) / 2, (ch - previewHeight) / 2, previewWidth, previewHeight, 0, 0, previewWidth, previewHeight);
        }
        const previewBlob = yield new Promise((resolve) => previewCanvas.toBlob(resolve));
        return previewBlob;
    });
}
