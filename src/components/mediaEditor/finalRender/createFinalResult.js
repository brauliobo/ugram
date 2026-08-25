import {createPosterFromMedia} from '@helpers/createPoster';
import noop from '@helpers/noop';
import detectVideoHasSound from '@helpers/video/detectVideoHasSound';
import {logger} from '@lib/logger';
import {mediaEditorAdjustmentConfig} from '@components/mediaEditor/adjustmentConfig';
import BrushPainter from '@components/mediaEditor/canvas/brushPainter';
import {getMediaEditorCropViewport} from '@components/mediaEditor/canvas/sceneGeometry';
import {checkIfHasAnimatedStickers, cleanupWebGl, snapToAvailableQuality} from '@components/mediaEditor/utils';
import {draw} from '@components/mediaEditor/webgl/draw';
import {initWebGL} from '@components/mediaEditor/webgl/initWebGL';
import getResultSize from '@components/mediaEditor/finalRender/getResultSize';
import getResultTransform from '@components/mediaEditor/finalRender/getResultTransform';
import getScaledLayersAndLines from '@components/mediaEditor/finalRender/getScaledLayersAndLines';
import renderToActualVideo from '@components/mediaEditor/finalRender/renderToActualVideo';
import renderToImage from '@components/mediaEditor/finalRender/renderToImage';
import renderToVideoGIF from '@components/mediaEditor/finalRender/renderToVideoGIF';
import spawnAnimatedPreview from '@components/mediaEditor/finalRender/spawnAnimatedPreview';

const log = logger('MediaEditor.createFinalResult');

export async function createFinalResult(session) {
  const {runtime, snapshot} = session;
  const {editor, media, options} = snapshot;
  const cropOffset = getMediaEditorCropViewport(editor.canvasSize);
  const hasAnimatedStickers = checkIfHasAnimatedStickers(media.resizableLayers) && options.canImageResultInGIF;
  const willResultInVideo = hasAnimatedStickers || options.mediaType === 'video';
  const videoType = options.mediaType === 'video' ? 'video' : hasAnimatedStickers ? 'gif' : undefined;
  const [, maxHeight] = getResultSize({
    cropOffset,
    imageRatio: editor.mediaRatio,
    imageWidth: editor.sourceWidth,
    newRatio: media.currentImageRatio,
    scale: media.scale,
    videoType
  });
  const maxQuality = snapToAvailableQuality(maxHeight);
  let [scaledWidth, scaledHeight] = getResultSize({
    cropOffset,
    imageRatio: editor.mediaRatio,
    imageWidth: editor.sourceWidth,
    newRatio: media.currentImageRatio,
    quality: willResultInVideo ? Math.min(maxQuality, media.videoQuality) : undefined,
    scale: media.scale,
    videoType
  });
  if(options.isVideoAvatarMode && options.mediaType === 'video') {
    [scaledWidth, scaledHeight] = capResultSize(scaledWidth, scaledHeight, 800, true);
  }
  if(options.isEditingForAvatar && options.mediaType === 'image') {
    [scaledWidth, scaledHeight] = capResultSize(scaledWidth, scaledHeight, 800, false);
  }

  const imageCanvas = document.createElement('canvas');
  imageCanvas.width = scaledWidth;
  imageCanvas.height = scaledHeight;
  const gl = imageCanvas.getContext('webgl', {preserveDrawingBuffer: true});
  let webGlCleaned = false;
  const cleanup = () => {
    if(webGlCleaned) return;
    webGlCleaned = true;
    cleanupWebGl(gl);
    log('cleaning up webgl');
  };
  let renderResult;
  try {
    const payload = await initWebGL({
      gl,
      mediaSrc: runtime.mediaSrc,
      mediaType: options.mediaType,
      videoTime: media.videoCropStart,
      waitToSeek: false
    });
    if(options.mediaType === 'video' && !session.hasModifications) {
      const originalBlob = await session.getMediaBlob();
      if(!originalBlob) throw new Error('Failed to get original media blob');
      const video = payload.media.video;
      const poster = await createPosterFromMedia(video);
      const hasSound = await detectVideoHasSound(video);
      const width = video.videoWidth;
      const height = video.videoHeight;
      const animatedPreview = await spawnAnimatedPreview({
        cropOffset,
        previewBlob: poster.blob,
        scaledHeight: height,
        scaledWidth: width,
        session
      });
      cleanup();
      return {
        animatedPreview,
        editingMediaState: structuredClone(media),
        getResult: () => ({blob: originalBlob, hasSound, thumb: poster}),
        height,
        isVideo: true,
        originalSize: [width, height],
        preview: poster.blob,
        width
      };
    }

    const finalTransform = getResultTransform({
      cropOffset,
      imageHeight: payload.media.height,
      imageWidth: payload.media.width,
      scaledHeight,
      scaledWidth,
      snapshot
    });
    const drawToImageCanvas = () => draw(gl, payload, {
      ...finalTransform,
      ...Object.fromEntries(mediaEditorAdjustmentConfig.map(({key, to100}) => [
        key,
        media.adjustments[key] / (to100 ? 100 : 50)
      ])),
      imageSize: [payload.media.width, payload.media.height]
    });
    if(options.mediaType === 'image') drawToImageCanvas();
    const {scaledLayers, scaledLines} = getScaledLayersAndLines(snapshot, finalTransform, scaledWidth, scaledHeight);
    const brushCanvas = document.createElement('canvas');
    brushCanvas.width = scaledWidth;
    brushCanvas.height = scaledHeight;
    const brushPainter = new BrushPainter({targetCanvas: brushCanvas, imageCanvas});
    brushPainter.saveLastLine();
    scaledLines.forEach(line => brushPainter.drawLine(line));
    const resultCanvas = document.createElement('canvas');
    resultCanvas.width = scaledWidth;
    resultCanvas.height = scaledHeight;
    const ctx = resultCanvas.getContext('2d', {willReadFrequently: true});
    const renderOptions = {
      brushCanvas,
      ctx,
      imageCanvas,
      resultCanvas,
      scaledHeight,
      scaledLayers,
      scaledWidth,
      session
    };
    if(options.mediaType === 'video') {
      renderResult = await renderToActualVideo({
        ...renderOptions,
        drawToImageCanvas,
        hasAnimatedStickers,
        imageCanvasGL: gl,
        renderingPayload: payload
      });
    } else if(hasAnimatedStickers) {
      renderResult = await renderToVideoGIF(renderOptions);
    } else {
      renderResult = await renderToImage(renderOptions);
    }
    const animatedPreview = renderResult.preview ? await spawnAnimatedPreview({
      cropOffset,
      previewBlob: renderResult.preview,
      scaledHeight,
      scaledWidth,
      session
    }) : undefined;
    Promise.resolve(renderResult.getResult()).catch(noop).finally(cleanup);
    return {
      ...renderResult,
      animatedPreview,
      editingMediaState: structuredClone(media),
      height: scaledHeight,
      originalSize: [payload.media.width, payload.media.height],
      width: scaledWidth
    };
  } catch(error) {
    renderResult?.cancel?.();
    cleanup();
    throw error;
  }
}

function capResultSize(width, height, maximum, even) {
  const size = Math.max(width, height);
  if(size <= maximum) return [width, height];
  const scale = maximum / size;
  const snap = value => even ? Math.round(value * scale / 2) * 2 : Math.round(value * scale);
  return [snap(width), snap(height)];
}
