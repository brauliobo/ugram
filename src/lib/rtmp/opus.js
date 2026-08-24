var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { encodeFlacFrame } from '@lib/rtmp/flac';
export function reencodeOpusToFlac(params) {
    return __awaiter(this, void 0, void 0, function* () {
        const { decodeOpus, chunk, samples } = params;
        const samplesPerFrame = 2048;
        let pcms = null;
        let pendingPcmsCount = 0;
        let totalPcmCount = 0;
        const flacFrames = [];
        function encodePendingPcms(force = false) {
            if (!force && pendingPcmsCount < samplesPerFrame)
                return;
            const blockSize = force ? pendingPcmsCount : samplesPerFrame;
            const frame = encodeFlacFrame({
                index: flacFrames.length,
                blockSize,
                pcms
            });
            pendingPcmsCount -= blockSize;
            flacFrames.push(frame);
        }
        for (const sample of samples) {
            const { channelData, samplesDecoded } = yield decodeOpus(chunk.subarray(sample.offset, sample.offset + sample.size));
            pendingPcmsCount += samplesDecoded;
            totalPcmCount += samplesDecoded;
            if (pcms === null)
                pcms = Array.from({ length: channelData.length }, () => []);
            for (let i = 0; i < channelData.length; i++) {
                pcms[i].push(floatPcmTo16BitPcm(channelData[i]));
            }
            encodePendingPcms();
        }
        encodePendingPcms(true);
        return flacFrames;
    });
}
function floatPcmTo16BitPcm(floatPcm) {
    const intPcm = new Int16Array(floatPcm.length);
    for (let i = 0; i < floatPcm.length; i++) {
        const sample = Math.max(-1, Math.min(1, floatPcm[i]));
        intPcm[i] = sample * 32767.5 - 0.5;
    }
    return intPcm;
}
