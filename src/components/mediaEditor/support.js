import { defaultCodec, highResCodec } from '@components/mediaEditor/finalRender/calcCodecAndBitrate';
let supportsVideo, supportsAudio;
export const MAX_EDITABLE_VIDEO_SIZE = 100 * 1024 * 1024; // 100 MB
export const supportsVideoEncoding = () => supportsVideo !== null && supportsVideo !== void 0 ? supportsVideo : (supportsVideo = (async() => {
    const configs = [highResCodec, defaultCodec];
    for (const config of configs) {
        try {
            const support = await VideoEncoder.isConfigSupported(config);
            if (!support.supported)
                return false;
        }
        catch (_a) {
            return false;
        }
    }
    return true;
})());
export const supportsAudioEncoding = () => supportsAudio !== null && supportsAudio !== void 0 ? supportsAudio : (supportsAudio = (async() => {
    const config = {
        codec: 'opus',
        sampleRate: 48000,
        numberOfChannels: 2,
        bitrate: 128000
    };
    try {
        const support = await AudioEncoder.isConfigSupported(config);
        return !!support.supported;
    }
    catch (_a) {
        return false;
    }
})());
