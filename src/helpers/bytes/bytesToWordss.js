import convertToUint8Array from '@helpers/bytes/convertToUint8Array';
export default function bytesToWordss(input) {
    const bytes = convertToUint8Array(input);
    const words = [];
    for (let i = 0, len = bytes.length; i < len; ++i) {
        words[i >>> 2] |= bytes[i] << (24 - (i % 4) * 8);
    }
    return new Uint32Array(words);
}
