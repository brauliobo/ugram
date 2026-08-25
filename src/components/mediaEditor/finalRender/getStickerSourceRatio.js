export default function getStickerSourceRatio(source, canvasIsSquare = false) {
  if(source instanceof HTMLImageElement) return source.naturalWidth / source.naturalHeight;
  if(source instanceof HTMLCanvasElement) return canvasIsSquare ? 1 : source.width / source.height;
  if(source instanceof HTMLVideoElement) return source.videoWidth / source.videoHeight;
}
