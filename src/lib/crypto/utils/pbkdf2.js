var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import subtle from '@lib/crypto/subtle';
export default function pbkdf2(buffer, salt, iterations) {
    return __awaiter(this, void 0, void 0, function* () {
        const importKey = yield subtle.importKey('raw', buffer, { name: 'PBKDF2' }, false, [/* 'deriveKey',  */ 'deriveBits']);
        /* await subtle.deriveKey(
          {
            name: 'PBKDF2',
            salt,
            iterations,
            hash: {name: 'SHA-512'}
          },
          importKey,
          {
            name: 'AES-CTR',
            length: 256
          },
          false,
          ['encrypt', 'decrypt']
        ); */
        const bits = subtle.deriveBits({
            name: 'PBKDF2',
            salt,
            iterations,
            hash: { name: 'SHA-512' }
        }, importKey, 512);
        return bits.then((buffer) => new Uint8Array(buffer));
    });
}
