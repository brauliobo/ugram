import StickerType from '@config/stickerType';
import drawStickerLayer from '@components/mediaEditor/finalRender/drawStickerLayer';
import drawTextLayer from '@components/mediaEditor/finalRender/drawTextLayer';
import getStickerSourceRatio from '@components/mediaEditor/finalRender/getStickerSourceRatio';

export default async function renderToImage({session, scaledLayers, ctx, imageCanvas, brushCanvas, resultCanvas}) {
  const {runtime, snapshot} = session;
  const {editor: {pixelRatio}, options: {canImageResultInGIF, dontCreatePreview, imageQuality, imageType}} = snapshot;
  ctx.drawImage(imageCanvas, 0, 0);
  ctx.drawImage(brushCanvas, 0, 0);
  scaledLayers.forEach(layer => {
    if(layer.type === 'text') drawTextLayer(ctx, layer, pixelRatio);
    if(layer.type !== 'sticker' || (canImageResultInGIF && layer.sticker?.sticker !== StickerType.Static)) return;
    const source = runtime.stickerSources[layer.id];
    const ratio = source && getStickerSourceRatio(source);
    if(ratio) drawStickerLayer(ctx, layer, source, ratio, pixelRatio);
  });
  const result = await new Promise(resolve => resultCanvas.toBlob(blob => resolve({
    blob,
    hasSound: false
  }), imageType, imageQuality));
  return {
    preview: dontCreatePreview ? undefined : result.blob,
    isVideo: false,
    getResult: () => result
  };
}
