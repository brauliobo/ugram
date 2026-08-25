import { snapToViewport } from '@components/mediaEditor/utils';
import { STICKER_SIZE } from '@components/mediaEditor/finalRender/constants';
export default function drawStickerLayer(ctx, layer, source, ratio, pixelRatio, densityAware = true) {
    const size = STICKER_SIZE * layer.scale * (densityAware ? pixelRatio : 1);
    ctx.save();
    ctx.translate(layer.position[0], layer.position[1]);
    ctx.rotate(layer.rotation);
    const [w, h] = snapToViewport(ratio, size, size);
    ctx.drawImage(source, -size / 2 + (size - w) / 2, -size / 2 + (size - h) / 2, w, h);
    ctx.restore();
}
