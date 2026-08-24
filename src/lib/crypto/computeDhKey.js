var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { bigIntFromBytes, bigIntToSigned } from '@helpers/bigInt/bigIntConversion';
import cryptoWorker from '@lib/crypto/cryptoMessagePort';
import { verifyDhPublicValue } from '@lib/crypto/dhValidation';
export default function computeDhKey(g_b, a, p) {
    return __awaiter(this, void 0, void 0, function* () {
        // g_b is the peer public value relayed by the server — reject a degenerate or
        // out-of-range value (0, 1, p-1, …) before it forces the key to a known one.
        verifyDhPublicValue(g_b, p);
        const key = yield cryptoWorker.invokeCrypto('mod-pow', g_b, a, p);
        const keySha1Hashed = yield cryptoWorker.invokeCrypto('sha1', key);
        const key_fingerprint = keySha1Hashed.slice(-8).reverse();
        const key_fingerprint_long = bigIntToSigned(bigIntFromBytes(key_fingerprint)).toString(10);
        return { key, key_fingerprint: key_fingerprint_long };
    });
}
