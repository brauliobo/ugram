import aesjs from 'aes-js';

export function aesCbcEncrypt(key, iv, data) {
    if (data.length % 16 !== 0) {
        throw new Error(`AES-CBC plaintext length not 16-aligned: ${data.length}`);
    }
    const cipher = new aesjs.ModeOfOperation.cbc(key, iv);
    return cipher.encrypt(data);
}
export function aesCbcDecrypt(key, iv, data) {
    if (data.length % 16 !== 0) {
        throw new Error(`AES-CBC ciphertext length not 16-aligned: ${data.length}`);
    }
    const cipher = new aesjs.ModeOfOperation.cbc(key, iv);
    return cipher.decrypt(data);
}
