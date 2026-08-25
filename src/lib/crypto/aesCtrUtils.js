import CTR from '@lib/crypto/utils/aesCTR';
import subtle from '@lib/crypto/subtle';
const aesCTRs = new Map();
let lastCTRId = -1;
export async function aesCtrPrepare({encKey, encIv, decKey, decIv}) {
    const id = ++lastCTRId;
    const a = [['encrypt', encKey], ['decrypt', decKey]];
    const promises = a.map(([mode, key]) => {
        return subtle.importKey('raw', key, { name: 'AES-CTR' }, false, [mode]);
    });
    const [encCryptoKey, decCryptoKey] = await Promise.all(promises);
    const enc = new CTR('encrypt', encCryptoKey, encIv.slice());
    const dec = new CTR('decrypt', decCryptoKey, decIv.slice());
    const k = {
        enc,
        dec
    };
    aesCTRs.set(id, k);
    return id;
}
export async function aesCtrProcess({id, data, operation}) {
    const ctrs = aesCTRs.get(id);
    const result = await (operation === 'encrypt' ? ctrs.enc : ctrs.dec).update(data);
    return result;
}
export function aesCtrDestroy(id) {
    aesCTRs.delete(id);
}
