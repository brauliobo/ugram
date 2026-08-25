import noop from '@helpers/noop';
import {delay} from '@components/mediaEditor/utils';
import {FRAMES_PER_SECOND, STICKER_SIZE} from '@components/mediaEditor/finalRender/constants';
import {createExportLifecycle, EXPORT_CANCELED} from '@components/mediaEditor/finalRender/exportLifecycle';
import drawStickerLayer from '@components/mediaEditor/finalRender/drawStickerLayer';
import drawTextLayer from '@components/mediaEditor/finalRender/drawTextLayer';
import {generateVideoPreview} from '@components/mediaEditor/finalRender/generateVideoPreview';
import createStickerFrameByFrameRenderer from '@components/mediaEditor/finalRender/createStickerFrameByFrameRenderer';
import createMp4VideoEncoder from '@components/mediaEditor/finalRender/createMp4VideoEncoder';

export default async function renderToVideoGIF({
  scaledWidth,
  scaledHeight,
  scaledLayers,
  ctx,
  imageCanvas,
  brushCanvas,
  resultCanvas,
  session
}) {
  const {editor: {pixelRatio}, options: {dontCreatePreview}} = session.snapshot;
  const creationProgress = session.createProgress();
  const [, setProgress] = creationProgress;
  const renderers = new Map();
  const lifecycle = createExportLifecycle();
  let removeOutputCleanup = noop;
  setProgress(0);

  async function renderFrame(encoder, frameNo) {
    await Promise.all([...renderers.values()].map(renderer =>
      renderer.renderFrame(frameNo % renderer.getTotalFrames())
    ));
    ctx.clearRect(0, 0, scaledWidth, scaledHeight);
    ctx.drawImage(imageCanvas, 0, 0);
    ctx.drawImage(brushCanvas, 0, 0);
    scaledLayers.forEach(layer => {
      if(layer.type === 'text') drawTextLayer(ctx, layer, pixelRatio);
      if(layer.type !== 'sticker' || !renderers.has(layer.id)) return;
      const renderer = renderers.get(layer.id);
      drawStickerLayer(ctx, layer, renderer.getRenderedFrame(), renderer.getRatio(), pixelRatio);
    });
    const videoFrame = new VideoFrame(resultCanvas, {
      duration: 1e6 / FRAMES_PER_SECOND,
      timestamp: frameNo * 1e6 / FRAMES_PER_SECOND
    });
    encoder.encode(videoFrame);
    videoFrame.close();
  }

  const resultPromise = (async() => {
    try {
      let maxFrames = 0;
      const encoderPromise = createMp4VideoEncoder({
        width: scaledWidth,
        height: scaledHeight,
        frameRate: FRAMES_PER_SECOND
      }).then(mp4Encoder => {
        removeOutputCleanup = lifecycle.addCleanup(() => mp4Encoder.cancel().catch(noop));
        lifecycle.addCleanup(() => mp4Encoder.encoder.close());
        return mp4Encoder;
      });
      const [mp4Encoder] = await lifecycle.race(Promise.all([
        encoderPromise,
        ...scaledLayers.map(async layer => {
          const renderer = createStickerFrameByFrameRenderer(layer.sticker?.sticker);
          if(!renderer) return;
          renderers.set(layer.id, renderer);
          lifecycle.addCleanup(() => renderer.destroy());
          await renderer.init(layer.sticker, STICKER_SIZE * layer.scale * pixelRatio);
          maxFrames = Math.max(maxFrames, renderer.getTotalFrames());
        }),
        delay(200)
      ]));
      lifecycle.throwIfCanceled();
      const encoder = mp4Encoder.encoder;
      for(let frameNo = 0; frameNo < maxFrames; frameNo++) {
        lifecycle.throwIfCanceled();
        await lifecycle.race(renderFrame(encoder, frameNo));
        setProgress((frameNo + 1) / maxFrames);
      }
      await lifecycle.race(encoder.flush());
      lifecycle.throwIfCanceled();
      const blob = await lifecycle.race(mp4Encoder.finalize());
      lifecycle.throwIfCanceled();
      removeOutputCleanup();
      lifecycle.cleanup();
      setProgress(1);
      return {blob, hasSound: false};
    } catch(error) {
      lifecycle.cleanup();
      throw error;
    }
  })();
  let result;
  resultPromise.then(value => result = value).catch(noop);
  let preview;
  try {
    preview = dontCreatePreview ? undefined : await generateVideoPreview({session, scaledWidth, scaledHeight});
  } catch(error) {
    lifecycle.cancel();
    throw error;
  }
  return {
    cancel: () => lifecycle.cancel(),
    creationProgress,
    getResult: () => result ?? resultPromise,
    isVideo: true,
    preview
  };
}

export {EXPORT_CANCELED};
