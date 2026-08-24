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
import { animate } from '@helpers/animation';
import deferredPromise from '@helpers/cancellablePromise';
import ListenerSetter from '@helpers/listenerSetter';
import { MediaSize } from '@helpers/mediaSize';
import noop from '@helpers/noop';
import clamp from '@helpers/number/clamp';
import { logger } from '@lib/logger';
import { useMediaEditorContext } from '@components/mediaEditor/context';
import { supportsAudioEncoding } from '@components/mediaEditor/support';
import { delay, snapToViewport } from '@components/mediaEditor/utils';
import calcCodecAndBitrate, { BITRATE_TARGET_FPS } from '@components/mediaEditor/finalRender/calcCodecAndBitrate';
import { FRAMES_PER_SECOND, STICKER_SIZE } from '@components/mediaEditor/finalRender/constants';
import drawStickerLayer from '@components/mediaEditor/finalRender/drawStickerLayer';
import drawTextLayer from '@components/mediaEditor/finalRender/drawTextLayer';
import { generateVideoPreview } from '@components/mediaEditor/finalRender/generateVideoPreview';
import ImageStickerFrameByFrameRenderer from '@components/mediaEditor/finalRender/imageStickerFrameByFrameRenderer';
import LottieStickerFrameByFrameRenderer from '@components/mediaEditor/finalRender/lottieStickerFrameByFrameRenderer';
import VideoStickerFrameByFrameRenderer from '@components/mediaEditor/finalRender/videoStickerFrameByFrameRenderer';
import StickerType from '@config/stickerType';
const EXPECTED_FPS = 30;
const VIDEO_COMPARISON_ERROR = 0.0001;
const THUMBNAIL_MAX_SIZE = 720;
const log = logger('MediaEditor.createFinalResult.renderToActualVideo');
export default function renderToActualVideo(_a) {
    return __awaiter(this, arguments, void 0, function* ({ renderingPayload, hasAnimatedStickers, scaledWidth, scaledHeight, scaledLayers, ctx, imageCanvasGL: gl, imageCanvas, drawToImageCanvas, brushCanvas, resultCanvas }) {
        const context = useMediaEditorContext();
        const { editorState: { pixelRatio }, mediaState: { videoCropStart, videoCropLength, videoMuted, videoThumbnailPosition }, getMediaBlob, dontCreatePreview } = context;
        const { media: { video } } = renderingPayload;
        const owner = getOwner();
        // Profile video avatars must stay within the server's spec — ≤30fps and ≤10s
        // (official clients cap there). Without this a high-res 60fps source produces
        // a 60fps file the server rejects, and a >10s source an over-long one. These
        // back up the trim UI's reactive clamp so the produced clip is always valid.
        const AVATAR_MAX_FPS = 30;
        const AVATAR_MAX_DURATION = 10;
        const minEncodeInterval = context.isVideoAvatarMode ? 1 / AVATAR_MAX_FPS : 0;
        video.muted = true;
        const startTime = video.duration * videoCropStart;
        const rawEndTime = video.duration * (videoCropStart + videoCropLength);
        const endTime = context.isVideoAvatarMode ? Math.min(rawEndTime, startTime + AVATAR_MAX_DURATION) : rawEndTime;
        const creationProgress = createSignal(0);
        const [progress, setProgress] = creationProgress;
        const renderers = new Map();
        const thumbnailCanvas = document.createElement('canvas');
        [thumbnailCanvas.width, thumbnailCanvas.height] = snapToViewport(scaledWidth / scaledHeight, Math.min(scaledWidth, THUMBNAIL_MAX_SIZE), Math.min(scaledHeight, THUMBNAIL_MAX_SIZE));
        const thumbnailCtx = thumbnailCanvas.getContext('2d');
        const thumbnailTime = videoThumbnailPosition * video.duration;
        // The encode loop tracks clip-relative time (mediaTime - startTime), so the
        // in-loop cover capture must compare against the clip-relative cover time;
        // the out-of-loop fallback seeks the source video to `thumbnailTime` directly.
        const thumbnailTimeInClip = thumbnailTime - startTime;
        let currentVideoFrameDeferred, encodingPausedDeferred, lastTime = 0, lastEncodedTime = -Infinity, frameCallbackId, drewThumbnail = false, canceled = false, progressRAF = 0;
        const canceledDeferred = deferredPromise();
        // swallow the rejection so it never becomes an unhandled rejection if nothing races it
        canceledDeferred.catch(noop);
        function throwIfCanceled() {
            if (canceled)
                throw ThrowReason.Canceled;
        }
        function raceCancel(p) {
            return Promise.race([p, canceledDeferred]);
        }
        const listenerSetter = new ListenerSetter;
        listenerSetter.add(window)('focus', () => {
            var _a;
            log('window focus changed', 'focused');
            (_a = encodingPausedDeferred === null || encodingPausedDeferred === void 0 ? void 0 : encodingPausedDeferred.resolve) === null || _a === void 0 ? void 0 : _a.call(encodingPausedDeferred);
            encodingPausedDeferred = undefined;
        });
        listenerSetter.add(window)('blur', () => {
            log('window focus changed', 'blurred');
            encodingPausedDeferred = deferredPromise();
            currentVideoFrameDeferred === null || currentVideoFrameDeferred === void 0 ? void 0 : currentVideoFrameDeferred.reject(ThrowReason.EncodingPaused);
        });
        function initMuxerAndEncoder() {
            return __awaiter(this, void 0, void 0, function* () {
                const { BufferTarget, EncodedAudioPacketSource, EncodedPacket, EncodedVideoPacketSource, Mp4OutputFormat, Output } = yield import('mediabunny');
                let audioBuffer, mediaBlob;
                if (!videoMuted && (yield supportsAudioEncoding()) && (mediaBlob = yield getMediaBlob()))
                    try {
                        audioBuffer = yield extractAudioFragment(mediaBlob, startTime, endTime);
                    }
                    catch (_a) { }
                const output = new Output({
                    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
                    target: new BufferTarget()
                });
                const videoSource = new EncodedVideoPacketSource('avc');
                output.addVideoTrack(videoSource);
                const audioSource = audioBuffer ? new EncodedAudioPacketSource('opus') : undefined;
                if (audioSource)
                    output.addAudioTrack(audioSource);
                yield output.start();
                // packets must be added sequentially (decode order + backpressure), but the encoder callback is sync
                let videoAddChain = Promise.resolve();
                const encoder = new VideoEncoder({
                    output: (chunk, meta) => {
                        videoAddChain = videoAddChain.then(() => videoSource.add(EncodedPacket.fromEncodedChunk(chunk), meta));
                        videoAddChain.catch(noop); // the rejection still surfaces when the chain is awaited before finalize
                    },
                    error: (e) => console.error(e)
                });
                const codecAndBitrate = calcCodecAndBitrate(scaledWidth, scaledHeight, BITRATE_TARGET_FPS);
                // Profile video avatars: clamp the bitrate so a ~10s clip stays under the
                // server's profile-video size limit (~2MB). The generic editor bitrate
                // (6-20 Mbps) would produce multi-MB files the server rejects/re-encodes.
                if (context.isVideoAvatarMode) {
                    const AVATAR_MAX_BITRATE = 1.5e6;
                    codecAndBitrate.bitrate = Math.min(codecAndBitrate.bitrate, AVATAR_MAX_BITRATE);
                }
                encoder.configure(Object.assign({ width: scaledWidth, height: scaledHeight }, codecAndBitrate));
                return {
                    output,
                    encoder,
                    audioBuffer,
                    addAudioChunk: (chunk, meta) => audioSource.add(EncodedPacket.fromEncodedChunk(chunk), meta),
                    waitForVideoPackets: () => videoAddChain
                };
            });
        }
        function drawToTexture() {
            gl.bindTexture(gl.TEXTURE_2D, renderingPayload.texture);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video);
        }
        function initStickerRenderers() {
            return __awaiter(this, void 0, void 0, function* () {
                yield Promise.all(scaledLayers.map((layer) => __awaiter(this, void 0, void 0, function* () {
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
                })));
            });
        }
        let ThrowReason;
        (function (ThrowReason) {
            ThrowReason[ThrowReason["EncodingPaused"] = 0] = "EncodingPaused";
            ThrowReason[ThrowReason["TimeLoopback"] = 1] = "TimeLoopback";
            ThrowReason[ThrowReason["Canceled"] = 2] = "Canceled";
        })(ThrowReason || (ThrowReason = {}));
        ;
        function prepareAndRenderFrame(encoder, frameNo) {
            return __awaiter(this, void 0, void 0, function* () {
                currentVideoFrameDeferred = deferredPromise();
                const callback = (mediaTime) => {
                    drawToTexture();
                    video.pause();
                    currentVideoFrameDeferred.resolve(mediaTime);
                };
                if (frameNo === 0)
                    callback(0);
                else {
                    frameCallbackId = video.requestVideoFrameCallback((_, { mediaTime }) => void callback(mediaTime));
                    if (video.paused)
                        yield video.play();
                }
                let mediaTime;
                try {
                    mediaTime = yield currentVideoFrameDeferred;
                }
                catch (e) {
                    video.pause();
                    if (e === ThrowReason.Canceled || canceled)
                        throw ThrowReason.Canceled;
                    if (e === ThrowReason.EncodingPaused && encodingPausedDeferred) {
                        yield encodingPausedDeferred;
                        log('paused case was playing', lastTime + startTime);
                        const deferred = deferredPromise();
                        listenerSetter.add(video)('seeked', () => {
                            deferred.resolve();
                        }, { once: true });
                        video.currentTime = lastTime + startTime;
                        yield deferred;
                    }
                    throw e;
                }
                const currentTime = frameNo === 0 ? 0 : mediaTime - startTime;
                if (currentTime < lastTime)
                    throw ThrowReason.TimeLoopback;
                // Fill static frame with stickers frames
                if (hasAnimatedStickers) {
                    const untilFrame = Math.round(currentTime * EXPECTED_FPS);
                    for (let frame = Math.round(lastTime * EXPECTED_FPS) + 1; frame < untilFrame; frame++) {
                        yield renderFrame({
                            frameNo: frame / EXPECTED_FPS * FRAMES_PER_SECOND | 0,
                            timestamp: frame / EXPECTED_FPS * 1e6 | 0,
                            appendToMuxer: true,
                            encoder
                        });
                    }
                }
                lastTime = currentTime;
                // Avatar fps cap: skip encoding frames that fall within the same 1/30s slot
                // as the previously encoded one (still advances the source frame-by-frame).
                if (frameNo !== 0 && currentTime - lastEncodedTime < minEncodeInterval - VIDEO_COMPARISON_ERROR) {
                    return;
                }
                lastEncodedTime = currentTime;
                yield renderFrame({
                    frameNo: currentTime * FRAMES_PER_SECOND | 0,
                    timestamp: currentTime * 1e6 | 0,
                    appendToMuxer: true,
                    encoder
                });
                // Save the thumbnail if it's more or less in the same frame as the current time
                if (!drewThumbnail && thumbnailTimeInClip - 0.5 / EXPECTED_FPS <= currentTime && currentTime <= thumbnailTimeInClip + 0.5 / EXPECTED_FPS) {
                    drewThumbnail = true;
                    thumbnailCtx.drawImage(resultCanvas, 0, 0, thumbnailCanvas.width, thumbnailCanvas.height);
                }
            });
        }
        function renderFrame(_a) {
            return __awaiter(this, arguments, void 0, function* ({ frameNo, timestamp, appendToMuxer, encoder }) {
                const promises = Array.from(renderers.values()).map((renderer) => renderer.renderFrame(frameNo % (renderer.getTotalFrames())));
                yield Promise.all(promises);
                drawToImageCanvas();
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
                if (!appendToMuxer)
                    return;
                const videoFrame = new VideoFrame(resultCanvas, { timestamp });
                encoder.encode(videoFrame);
                videoFrame.close();
            });
        }
        function updateProgress(targetProgress) {
            const speed = 0.05;
            const currentProgress = progress();
            const delta = targetProgress - currentProgress;
            if (delta < 0.0025) { // fourth of a percent
                setProgress(targetProgress);
                return;
            }
            setProgress(currentProgress + delta * speed);
            progressRAF = requestAnimationFrame(() => updateProgress(targetProgress));
        }
        function cleanup(encoder) {
            encoder.close();
            Array.from(renderers.values()).forEach((renderer) => renderer.destroy());
            listenerSetter.removeAll();
            cancelAnimationFrame(progressRAF);
            video.src = '';
            video.load();
        }
        setProgress(0);
        const preview = dontCreatePreview ? undefined : yield runWithOwner(owner, () => generateVideoPreview({ scaledWidth, scaledHeight }));
        const resultPromise = new Promise((resolve, reject) => __awaiter(this, void 0, void 0, function* () {
            let encoder;
            const finishCanceled = () => {
                var _a;
                try {
                    (_a = video.cancelVideoFrameCallback) === null || _a === void 0 ? void 0 : _a.call(video, frameCallbackId);
                }
                catch (_b) { }
                try {
                    video.pause();
                }
                catch (_c) { }
                if (encoder) {
                    try {
                        cleanup(encoder);
                    }
                    catch (_d) { }
                }
                else {
                    Array.from(renderers.values()).forEach((renderer) => {
                        try {
                            renderer.destroy();
                        }
                        catch (_a) { }
                    });
                    listenerSetter.removeAll();
                    cancelAnimationFrame(progressRAF);
                }
                reject(ThrowReason.Canceled);
            };
            try {
                const firstFrameSeekDeferred = deferredPromise();
                video.currentTime = video.duration * videoCropStart;
                video.addEventListener('seeked', () => void firstFrameSeekDeferred.resolve(), { once: true });
                const initResults = yield raceCancel(Promise.all([
                    initMuxerAndEncoder(),
                    delay(200),
                    firstFrameSeekDeferred,
                    initStickerRenderers()
                ]));
                const { output, encoder: createdEncoder, audioBuffer, addAudioChunk, waitForVideoPackets } = initResults[0];
                encoder = createdEncoder;
                throwIfCanceled();
                let frameNo = 0;
                let done = false;
                animate(() => {
                    if (encodingPausedDeferred)
                        return true;
                    if (canceled) {
                        done = true;
                        return false;
                    }
                    if (video.currentTime >= endTime - VIDEO_COMPARISON_ERROR) {
                        done = true;
                        currentVideoFrameDeferred === null || currentVideoFrameDeferred === void 0 ? void 0 : currentVideoFrameDeferred.resolve(endTime);
                    }
                    return !done;
                });
                while (video.currentTime < endTime - VIDEO_COMPARISON_ERROR) {
                    throwIfCanceled();
                    try {
                        log('prepareAndRenderFrame', frameNo);
                        if (encodingPausedDeferred) {
                            log('paused case was paused', lastTime + startTime);
                            yield raceCancel(encodingPausedDeferred);
                        }
                        yield prepareAndRenderFrame(encoder, frameNo);
                    }
                    catch (e) {
                        if (e === ThrowReason.Canceled || canceled)
                            throw ThrowReason.Canceled;
                        if (typeof e !== 'number')
                            break;
                        if (e === ThrowReason.EncodingPaused)
                            yield raceCancel(encodingPausedDeferred);
                        else if (e === ThrowReason.TimeLoopback)
                            break;
                    }
                    updateProgress(clamp((video.currentTime - startTime) / (endTime - startTime), 0, 1));
                    frameNo++;
                }
                done = true;
                video.cancelVideoFrameCallback(frameCallbackId);
                video.pause();
                throwIfCanceled();
                // const endrendering = performance.now();
                if (!drewThumbnail) {
                    const deferred = deferredPromise();
                    video.addEventListener('seeked', () => {
                        deferred.resolve();
                    }, { once: true });
                    video.currentTime = thumbnailTime;
                    yield raceCancel(Promise.race([deferred, delay(2000)])); // just in case you know
                    throwIfCanceled();
                    drawToTexture();
                    yield renderFrame({ frameNo: 0, timestamp: 0, appendToMuxer: false, encoder });
                    thumbnailCtx.drawImage(resultCanvas, 0, 0, thumbnailCanvas.width, thumbnailCanvas.height);
                }
                if (audioBuffer)
                    yield raceCancel(encodeAndMuxAudio(audioBuffer, addAudioChunk));
                throwIfCanceled();
                yield raceCancel(encoder.flush());
                throwIfCanceled();
                yield raceCancel(waitForVideoPackets());
                throwIfCanceled();
                yield raceCancel(output.finalize());
                throwIfCanceled();
                cleanup(encoder);
                const { buffer } = output.target;
                setProgress(1);
                const thumbBlob = yield new Promise(resolve => thumbnailCanvas.toBlob(resolve));
                resolve({
                    blob: new Blob([buffer], { type: 'video/mp4' }),
                    hasSound: !!audioBuffer,
                    thumb: {
                        blob: thumbBlob,
                        size: new MediaSize(thumbnailCanvas.width, thumbnailCanvas.height)
                    }
                });
            }
            catch (e) {
                if (e === ThrowReason.Canceled || canceled) {
                    finishCanceled();
                    return;
                }
                reject(e);
            }
            // alert(JSON.stringify({
            //   avg,
            //   total: endrendering - startrendering,
            //   frameNo,
            //   duration: video.duration
            // }, null, 2));
        }));
        let result;
        resultPromise.then((value) => (result = value)).catch(noop);
        return {
            preview,
            isVideo: true,
            videoDuration: video.duration,
            getResult: () => {
                return result !== null && result !== void 0 ? result : resultPromise;
            },
            cancel: () => {
                var _a;
                if (canceled)
                    return;
                canceled = true;
                // unblock anything awaiting these so the pipeline aborts immediately
                canceledDeferred.reject(ThrowReason.Canceled);
                currentVideoFrameDeferred === null || currentVideoFrameDeferred === void 0 ? void 0 : currentVideoFrameDeferred.reject(ThrowReason.Canceled);
                (_a = encodingPausedDeferred === null || encodingPausedDeferred === void 0 ? void 0 : encodingPausedDeferred.resolve) === null || _a === void 0 ? void 0 : _a.call(encodingPausedDeferred);
            },
            creationProgress
        };
        // const div = document.createElement('div')
        // div.style.position = 'fixed';
        // div.style.zIndex = '1000';
        // div.style.top = '50%';
        // div.style.left = '50%';
        // div.style.transform = 'translate(-50%, -50%)';
        // const img = document.createElement('video')
        // img.src = URL.createObjectURL(blob)
        // img.controls = true
        // img.autoplay = true
        // img.loop = true
        // img.style.maxWidth = '450px'
        // div.append(img)
        // document.body.append(div)
    });
}
function extractAudioFragment(blob, startTime, endTime) {
    return __awaiter(this, void 0, void 0, function* () {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const arrayBuffer = yield blob.arrayBuffer();
        const fullAudioBuffer = yield audioContext.decodeAudioData(arrayBuffer);
        const sampleRate = fullAudioBuffer.sampleRate;
        const startSample = Math.floor(startTime * sampleRate);
        const endSample = Math.floor(endTime * sampleRate);
        const frameCount = endSample - startSample;
        const numChannels = fullAudioBuffer.numberOfChannels;
        const fragmentBuffer = audioContext.createBuffer(numChannels, frameCount, sampleRate);
        for (let ch = 0; ch < numChannels; ch++) {
            const fullData = fullAudioBuffer.getChannelData(ch);
            fragmentBuffer.copyToChannel(fullData.subarray(startSample, endSample), ch);
        }
        return fragmentBuffer;
    });
}
function encodeAndMuxAudio(audioBuffer, onChunk) {
    return __awaiter(this, void 0, void 0, function* () {
        const sampleRate = audioBuffer.sampleRate;
        const numChannels = audioBuffer.numberOfChannels;
        const totalFrames = audioBuffer.length;
        // Interleave audio for WebCodecs
        const interleaved = new Float32Array(totalFrames * numChannels);
        for (let ch = 0; ch < numChannels; ch++) {
            const channelData = audioBuffer.getChannelData(ch);
            for (let i = 0; i < totalFrames; i++) {
                interleaved[i * numChannels + ch] = channelData[i];
            }
        }
        // packets must be added sequentially (decode order + backpressure), but the encoder callback is sync
        let addChain = Promise.resolve();
        const encoder = new AudioEncoder({
            output: (chunk, meta) => {
                addChain = addChain.then(() => onChunk(chunk, meta));
                addChain.catch(noop); // the rejection still surfaces when the chain is awaited below
            },
            error: (e) => console.error('AudioEncoder error:', e)
        });
        encoder.configure({
            codec: 'opus',
            sampleRate,
            numberOfChannels: audioBuffer.numberOfChannels,
            bitrate: 128000
        });
        const audioData = new AudioData({
            format: 'f32',
            sampleRate,
            numberOfFrames: audioBuffer.duration * audioBuffer.sampleRate,
            numberOfChannels: audioBuffer.numberOfChannels,
            timestamp: 0,
            data: interleaved
        });
        encoder.encode(audioData);
        audioData.close();
        yield encoder.flush();
        encoder.close();
        yield addChain;
    });
}
