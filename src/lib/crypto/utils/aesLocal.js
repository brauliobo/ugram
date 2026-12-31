import SuperMessagePort from '@lib/superMessagePort';
const IV_LENGTH = 12;
export async function encryptLocalData({key, data}) {
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, data);
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(encrypted), iv.length);
    return new SuperMessagePort.TransferableResult(combined, [combined.buffer]);
}
export async function decryptLocalData({key, encryptedData}) {
    const iv = encryptedData.slice(0, IV_LENGTH);
    const ciphertext = encryptedData.slice(IV_LENGTH);
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ciphertext);
    return new SuperMessagePort.TransferableResult(decrypted, [decrypted]);
}
