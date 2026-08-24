var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import createMp4VideoEncoder from '@components/mediaEditor/finalRender/createMp4VideoEncoder';
let supported;
export function canConvertGifToVideoSync() {
    return !!supported;
}
export function canConvertGifToVideo() {
    return __awaiter(this, void 0, void 0, function* () {
        if (supported !== undefined) {
            return supported;
        }
        if (typeof (ImageDecoder) === 'undefined' || typeof (VideoEncoder) === 'undefined') {
            return supported = false;
        }
        const { supportsVideoEncoding } = yield import('@components/mediaEditor/support');
        return supported = yield supportsVideoEncoding();
    });
}
export default function gifToVideo(blob, onProgress) {
    return __awaiter(this, void 0, void 0, function* () {
        const decoder = new ImageDecoder({ data: yield blob.arrayBuffer(), type: 'image/gif', preferAnimation: true });
        yield decoder.tracks.ready;
        const frameCount = decoder.tracks.selectedTrack.frameCount;
        const { image: firstFrame } = yield decoder.decode({ frameIndex: 0 });
        // * H.264 requires even dimensions
        const width = firstFrame.displayWidth & ~1;
        const height = firstFrame.displayHeight & ~1;
        firstFrame.close();
        const canvas = new OffscreenCanvas(width, height);
        const ctx = canvas.getContext('2d');
        const { encoder, finalize } = yield createMp4VideoEncoder({ width, height });
        let duration = 0;
        try {
            for (let i = 0; i < frameCount; ++i) {
                const { image } = yield decoder.decode({ frameIndex: i });
                const frameDuration = image.duration || 1e5; // gifs with no delay play at ~10fps
                ctx.drawImage(image, 0, 0, width, height);
                image.close();
                const videoFrame = new VideoFrame(canvas, {
                    timestamp: duration,
                    duration: frameDuration
                });
                encoder.encode(videoFrame, { keyFrame: i % 30 === 0 });
                videoFrame.close();
                duration += frameDuration;
                onProgress === null || onProgress === void 0 ? void 0 : onProgress((i + 1) / frameCount);
            }
            yield encoder.flush();
        }
        finally {
            encoder.close();
            decoder.close();
        }
        return {
            blob: yield finalize(),
            width,
            height,
            duration: duration / 1e6
        };
    });
}
