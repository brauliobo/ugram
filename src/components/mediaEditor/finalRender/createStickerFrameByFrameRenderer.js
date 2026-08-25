import StickerType from '@config/stickerType';
import ImageStickerFrameByFrameRenderer from '@components/mediaEditor/finalRender/imageStickerFrameByFrameRenderer';
import LottieStickerFrameByFrameRenderer from '@components/mediaEditor/finalRender/lottieStickerFrameByFrameRenderer';
import VideoStickerFrameByFrameRenderer from '@components/mediaEditor/finalRender/videoStickerFrameByFrameRenderer';

export default function createStickerFrameByFrameRenderer(type) {
  if(type === StickerType.Static) return new ImageStickerFrameByFrameRenderer();
  if(type === StickerType.Lottie) return new LottieStickerFrameByFrameRenderer();
  if(type === StickerType.WebM) return new VideoStickerFrameByFrameRenderer();
}
