import {processMediaEditorPoint, getMediaEditorCropViewport} from '@components/mediaEditor/canvas/sceneGeometry';
import {snapToViewport} from '@components/mediaEditor/utils';
import drawStickerLayer from '@components/mediaEditor/finalRender/drawStickerLayer';
import drawTextLayer from '@components/mediaEditor/finalRender/drawTextLayer';
import getStickerSourceRatio from '@components/mediaEditor/finalRender/getStickerSourceRatio';

export async function generateVideoPreview({session, scaledWidth, scaledHeight}) {
  const {runtime, snapshot} = session;
  const {
    editor: {canvasSize: [canvasWidth, canvasHeight], currentTab, finalTransform, pixelRatio},
    media: {resizableLayers, rotation}
  } = snapshot;
  const cropOffset = getMediaEditorCropViewport([canvasWidth, canvasHeight]);
  const isCropping = currentTab === 'crop';
  const ratio = scaledWidth / scaledHeight;
  const [previewWidth, previewHeight] = snapToViewport(
    ratio,
    isCropping ? cropOffset.width : canvasWidth,
    isCropping ? cropOffset.height : canvasHeight
  );
  const mirrorCanvas = document.createElement('canvas');
  [mirrorCanvas.width, mirrorCanvas.height] = [canvasWidth, canvasHeight];
  const previewCanvas = document.createElement('canvas');
  [previewCanvas.width, previewCanvas.height] = [previewWidth, previewHeight];
  const previewCtx = previewCanvas.getContext('2d');
  const mirrorCtx = mirrorCanvas.getContext('2d');
  mirrorCtx.drawImage(runtime.imageCanvas, 0, 0, canvasWidth, canvasHeight);
  mirrorCtx.drawImage(runtime.brushCanvas, 0, 0, canvasWidth, canvasHeight);
  const processedLayers = resizableLayers.map(layer => ({
    ...structuredClone(layer),
    position: processMediaEditorPoint(layer.position, [canvasWidth, canvasHeight], pixelRatio, finalTransform, false),
    rotation: layer.rotation + rotation,
    scale: layer.scale * finalTransform.scale,
    textInfo: layer.textInfo ? {
      ...structuredClone(layer.textInfo),
      size: layer.textInfo.size * layer.scale * finalTransform.scale
    } : undefined
  }));
  processedLayers.forEach(layer => {
    if(layer.type === 'text') drawTextLayer(mirrorCtx, layer, pixelRatio, false);
    if(layer.type !== 'sticker') return;
    const source = runtime.stickerSources[layer.id];
    const sourceRatio = source && getStickerSourceRatio(source, true);
    if(sourceRatio) drawStickerLayer(mirrorCtx, layer, source, sourceRatio, pixelRatio, false);
  });
  if(isCropping) {
    previewCtx.drawImage(
      mirrorCanvas,
      cropOffset.left + (cropOffset.width - previewWidth) / 2,
      cropOffset.top + (cropOffset.height - previewHeight) / 2,
      previewWidth,
      previewHeight,
      0,
      0,
      previewWidth,
      previewHeight
    );
  } else {
    previewCtx.drawImage(
      mirrorCanvas,
      (canvasWidth - previewWidth) / 2,
      (canvasHeight - previewHeight) / 2,
      previewWidth,
      previewHeight,
      0,
      0,
      previewWidth,
      previewHeight
    );
  }
  return new Promise(resolve => previewCanvas.toBlob(resolve));
}
