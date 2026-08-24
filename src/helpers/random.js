import randomize from '@helpers/array/randomize';
const arrays = {
    8: new Uint8Array(1),
    16: new Uint16Array(1),
    32: new Uint32Array(1)
};
export function nextRandomUint(bits) {
    const array = arrays[bits];
    randomize(array);
    return array[0];
}
export function randomLong() {
    return '' + nextRandomUint(32) + nextRandomUint(32) % 0xFFFFFF;
}
export function randomBytes(length) {
    return randomize(new Uint8Array(length));
}
/** Non-crypto fallback using Math.random. */
export function randomUint32Fast() {
    return (Math.random() * 0x100000000) >>> 0;
}
