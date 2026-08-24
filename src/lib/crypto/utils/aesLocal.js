var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import SuperMessagePort from '@lib/superMessagePort';
const IV_LENGTH = 12;
export function encryptLocalData(_a) {
    return __awaiter(this, arguments, void 0, function* ({ key, data }) {
        const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
        const encrypted = yield crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, data);
        const combined = new Uint8Array(iv.length + encrypted.byteLength);
        combined.set(iv, 0);
        combined.set(new Uint8Array(encrypted), iv.length);
        return new SuperMessagePort.TransferableResult(combined, [combined.buffer]);
    });
}
export function decryptLocalData(_a) {
    return __awaiter(this, arguments, void 0, function* ({ key, encryptedData }) {
        const iv = encryptedData.slice(0, IV_LENGTH);
        const ciphertext = encryptedData.slice(IV_LENGTH);
        const decrypted = yield crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ciphertext);
        return new SuperMessagePort.TransferableResult(decrypted, [decrypted]);
    });
}
