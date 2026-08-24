var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { defaultCodec, highResCodec } from '@components/mediaEditor/finalRender/calcCodecAndBitrate';
let supportsVideo, supportsAudio;
export const MAX_EDITABLE_VIDEO_SIZE = 100 * 1024 * 1024; // 100 MB
export const supportsVideoEncoding = () => supportsVideo !== null && supportsVideo !== void 0 ? supportsVideo : (supportsVideo = (() => __awaiter(void 0, void 0, void 0, function* () {
    const configs = [highResCodec, defaultCodec];
    for (const config of configs) {
        try {
            const support = yield VideoEncoder.isConfigSupported(config);
            if (!support.supported)
                return false;
        }
        catch (_a) {
            return false;
        }
    }
    return true;
}))());
export const supportsAudioEncoding = () => supportsAudio !== null && supportsAudio !== void 0 ? supportsAudio : (supportsAudio = (() => __awaiter(void 0, void 0, void 0, function* () {
    const config = {
        codec: 'opus',
        sampleRate: 48000,
        numberOfChannels: 2,
        bitrate: 128000
    };
    try {
        const support = yield AudioEncoder.isConfigSupported(config);
        return !!support.supported;
    }
    catch (_a) {
        return false;
    }
}))());
