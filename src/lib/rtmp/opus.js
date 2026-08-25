import {encodeFlacFrame} from '@lib/rtmp/flac';
export async function reencodeOpusToFlac(params) {
    const {decodeOpus, chunk, samples} = params;
    const samplesPerFrame = 2048;
    let pcms = null;
    let pendingPcmsCount = 0;
    let totalPcmCount = 0;
    const flacFrames = [];
    function encodePendingPcms(force = false) {
        if(!force && pendingPcmsCount < samplesPerFrame)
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
    for(const sample of samples) {
        const {channelData, samplesDecoded} = await decodeOpus(chunk.subarray(sample.offset, sample.offset + sample.size));
        pendingPcmsCount += samplesDecoded;
        totalPcmCount += samplesDecoded;
        if(pcms === null)
            pcms = Array.from({length: channelData.length}, () => []);
        for(let i = 0; i < channelData.length; i++) {
            pcms[i].push(floatPcmTo16BitPcm(channelData[i]));
        }
        encodePendingPcms();
    }
    encodePendingPcms(true);
    return flacFrames;
}
function floatPcmTo16BitPcm(floatPcm) {
    const intPcm = new Int16Array(floatPcm.length);
    for(let i = 0; i < floatPcm.length; i++) {
        const sample = Math.max(-1, Math.min(1, floatPcm[i]));
        intPcm[i] = sample * 32767.5 - 0.5;
    }
    return intPcm;
}
