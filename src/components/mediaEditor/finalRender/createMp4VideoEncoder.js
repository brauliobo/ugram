var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import noop from '@helpers/noop';
import calcCodecAndBitrate, { BITRATE_TARGET_FPS } from '@components/mediaEditor/finalRender/calcCodecAndBitrate';
export default function createMp4VideoEncoder(_a) {
    return __awaiter(this, arguments, void 0, function* ({ width, height, frameRate, onError }) {
        const { BufferTarget, EncodedPacket, EncodedVideoPacketSource, Mp4OutputFormat, Output } = yield import('mediabunny');
        const output = new Output({
            format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
            target: new BufferTarget()
        });
        const videoSource = new EncodedVideoPacketSource('avc');
        output.addVideoTrack(videoSource, { frameRate });
        yield output.start();
        // packets must be added sequentially (decode order + backpressure), but the encoder callback is sync
        let addChain = Promise.resolve();
        const encoder = new VideoEncoder({
            output: (chunk, meta) => {
                addChain = addChain.then(() => videoSource.add(EncodedPacket.fromEncodedChunk(chunk), meta));
                addChain.catch(noop); // the rejection still surfaces when finalize awaits the chain
            },
            error: onError || ((e) => console.error(e))
        });
        encoder.configure(Object.assign({ width,
            height }, calcCodecAndBitrate(width, height, BITRATE_TARGET_FPS)));
        return {
            encoder,
            cancel: () => output.cancel(),
            finalize: () => __awaiter(this, void 0, void 0, function* () {
                yield addChain;
                yield output.finalize();
                return new Blob([output.target.buffer], { type: 'video/mp4' });
            })
        };
    });
}
