var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createSignal, getOwner, runWithOwner } from 'solid-js';
import deferredPromise from '@helpers/cancellablePromise';
import noop from '@helpers/noop';
import { useMediaEditorContext } from '@components/mediaEditor/context';
import { delay } from '@components/mediaEditor/utils';
import { FRAMES_PER_SECOND, STICKER_SIZE } from '@components/mediaEditor/finalRender/constants';
import drawStickerLayer from '@components/mediaEditor/finalRender/drawStickerLayer';
import drawTextLayer from '@components/mediaEditor/finalRender/drawTextLayer';
import { generateVideoPreview } from '@components/mediaEditor/finalRender/generateVideoPreview';
import ImageStickerFrameByFrameRenderer from '@components/mediaEditor/finalRender/imageStickerFrameByFrameRenderer';
import LottieStickerFrameByFrameRenderer from '@components/mediaEditor/finalRender/lottieStickerFrameByFrameRenderer';
import VideoStickerFrameByFrameRenderer from '@components/mediaEditor/finalRender/videoStickerFrameByFrameRenderer';
import createMp4VideoEncoder from '@components/mediaEditor/finalRender/createMp4VideoEncoder';
import StickerType from '@config/stickerType';
export default function renderToVideoGIF(_a) {
    return __awaiter(this, arguments, void 0, function* ({ scaledWidth, scaledHeight, scaledLayers, ctx, imageCanvas, brushCanvas, resultCanvas }) {
        const owner = getOwner();
        const context = useMediaEditorContext();
        const { editorState: { pixelRatio }, dontCreatePreview } = context;
        const creationProgress = createSignal(0);
        const [, setProgress] = creationProgress;
        const renderers = new Map();
        let canceled = false;
        const CANCELED = Symbol('canceled');
        const canceledDeferred = deferredPromise();
        canceledDeferred.catch(noop);
        function throwIfCanceled() {
            if (canceled)
                throw CANCELED;
        }
        function raceCancel(p) {
            return Promise.race([p, canceledDeferred]);
        }
        function renderFrame(encoder, frameNo) {
            return __awaiter(this, void 0, void 0, function* () {
                const promises = Array.from(renderers.values()).map((renderer) => renderer.renderFrame(frameNo % (renderer.getTotalFrames() + 1)));
                yield Promise.all(promises);
                ctx.clearRect(0, 0, scaledWidth, scaledHeight);
                ctx.drawImage(imageCanvas, 0, 0);
                ctx.drawImage(brushCanvas, 0, 0);
                scaledLayers.forEach((layer) => {
                    if (layer.type === 'text')
                        drawTextLayer(context, ctx, layer);
                    if (layer.type === 'sticker' && renderers.has(layer.id)) {
                        const renderer = renderers.get(layer.id);
                        drawStickerLayer(context, ctx, layer, renderer.getRenderedFrame(), renderer.getRatio());
                    }
                });
                const videoFrame = new VideoFrame(resultCanvas, {
                    timestamp: (frameNo * 1e6) / FRAMES_PER_SECOND,
                    duration: 1e6 / FRAMES_PER_SECOND
                });
                encoder.encode(videoFrame);
                videoFrame.close();
            });
        }
        function cleanup(encoder) {
            encoder.close();
            Array.from(renderers.values()).forEach((renderer) => renderer.destroy());
        }
        const resultPromise = new Promise((resolve, reject) => __awaiter(this, void 0, void 0, function* () {
            let encoder;
            const finishCanceled = () => {
                if (encoder) {
                    try {
                        cleanup(encoder);
                    }
                    catch (_a) { }
                }
                else {
                    Array.from(renderers.values()).forEach((renderer) => {
                        try {
                            renderer.destroy();
                        }
                        catch (_a) { }
                    });
                }
                reject(CANCELED);
            };
            try {
                let maxFrames = 0;
                const [mp4Encoder] = yield raceCancel(Promise.all([
                    createMp4VideoEncoder({ width: scaledWidth, height: scaledHeight, frameRate: FRAMES_PER_SECOND }),
                    ...scaledLayers.map((layer) => __awaiter(this, void 0, void 0, function* () {
                        var _a;
                        if (!layer.sticker)
                            return;
                        const stickerType = (_a = layer.sticker) === null || _a === void 0 ? void 0 : _a.sticker;
                        let renderer;
                        if (stickerType === StickerType.Static)
                            renderer = new ImageStickerFrameByFrameRenderer();
                        if (stickerType === StickerType.Lottie)
                            renderer = new LottieStickerFrameByFrameRenderer();
                        if (stickerType === StickerType.WebM)
                            renderer = new VideoStickerFrameByFrameRenderer();
                        if (!renderer)
                            return;
                        renderers.set(layer.id, renderer);
                        yield renderer.init(layer.sticker, STICKER_SIZE * layer.scale * pixelRatio);
                        maxFrames = Math.max(maxFrames, renderer.getTotalFrames());
                    })),
                    delay(200)
                ]));
                throwIfCanceled();
                encoder = mp4Encoder.encoder;
                for (let frameNo = 0; frameNo <= maxFrames; frameNo++) {
                    throwIfCanceled();
                    yield raceCancel(renderFrame(encoder, frameNo));
                    setProgress(frameNo / maxFrames);
                }
                yield raceCancel(encoder.flush());
                throwIfCanceled();
                const blob = yield raceCancel(mp4Encoder.finalize());
                throwIfCanceled();
                cleanup(encoder);
                resolve({
                    blob,
                    hasSound: false
                });
            }
            catch (e) {
                if (e === CANCELED || canceled) {
                    finishCanceled();
                    return;
                }
                reject(e);
            }
        }));
        let result;
        resultPromise.then((value) => (result = value)).catch(noop);
        return {
            preview: dontCreatePreview ? undefined : yield runWithOwner(owner, () => generateVideoPreview({ scaledWidth, scaledHeight })),
            isVideo: true,
            getResult: () => {
                return result !== null && result !== void 0 ? result : resultPromise;
            },
            cancel: () => {
                if (canceled)
                    return;
                canceled = true;
                canceledDeferred.reject(CANCELED);
            },
            creationProgress
        };
    });
}
