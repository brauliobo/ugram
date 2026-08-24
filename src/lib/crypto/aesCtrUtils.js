var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import CTR from '@lib/crypto/utils/aesCTR';
import subtle from '@lib/crypto/subtle';
const aesCTRs = new Map();
let lastCTRId = -1;
export function aesCtrPrepare(_a) {
    return __awaiter(this, arguments, void 0, function* ({ encKey, encIv, decKey, decIv }) {
        const id = ++lastCTRId;
        const a = [['encrypt', encKey], ['decrypt', decKey]];
        const promises = a.map(([mode, key]) => {
            return subtle.importKey('raw', key, { name: 'AES-CTR' }, false, [mode]);
        });
        const [encCryptoKey, decCryptoKey] = yield Promise.all(promises);
        const enc = new CTR('encrypt', encCryptoKey, encIv.slice());
        const dec = new CTR('decrypt', decCryptoKey, decIv.slice());
        const k = {
            enc,
            dec
        };
        aesCTRs.set(id, k);
        return id;
    });
}
export function aesCtrProcess(_a) {
    return __awaiter(this, arguments, void 0, function* ({ id, data, operation }) {
        const ctrs = aesCTRs.get(id);
        const result = yield (operation === 'encrypt' ? ctrs.enc : ctrs.dec).update(data);
        return result;
    });
}
export function aesCtrDestroy(id) {
    aesCTRs.delete(id);
}
