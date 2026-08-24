var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { SALT_LENGTH } from '@lib/passcode/constants';
const ITERATIONS = 100000;
export function hashPasscode(passcode, salt) {
    return __awaiter(this, void 0, void 0, function* () {
        const encoder = new TextEncoder();
        const passcodeBytes = encoder.encode(passcode);
        passcode = '';
        const importedKey = yield crypto.subtle.importKey('raw', passcodeBytes, { name: 'PBKDF2' }, false, ['deriveBits']);
        const derivedBits = yield crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: ITERATIONS, hash: 'SHA-256' }, importedKey, 256);
        return new Uint8Array(derivedBits);
    });
}
export function deriveEncryptionKey(passcode, salt) {
    return __awaiter(this, void 0, void 0, function* () {
        const encoder = new TextEncoder();
        const passcodeBytes = encoder.encode(passcode);
        passcode = '';
        const importedKey = yield crypto.subtle.importKey('raw', passcodeBytes, { name: 'PBKDF2' }, false, ['deriveKey']);
        return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: ITERATIONS, hash: 'SHA-256' }, importedKey, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    });
}
export function createEncryptionArtifactsForPasscode(passcode) {
    return __awaiter(this, void 0, void 0, function* () {
        const encryptionSalt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
        const verificationSalt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
        const encryptionKey = yield deriveEncryptionKey(passcode, encryptionSalt);
        const verificationHash = yield hashPasscode(passcode, verificationSalt);
        passcode = '';
        return { verificationHash, verificationSalt, encryptionSalt, encryptionKey };
    });
}
