var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import bufferConcats from '@helpers/bytes/bufferConcats';
import CryptoWorker from '@lib/crypto/cryptoMessagePort';
export class MessageKeyUtils {
    static getAesKeyIv(authKey, msgKey, incoming, v1) {
        return __awaiter(this, void 0, void 0, function* () {
            const x = incoming ? 8 : 0;
            if (v1) {
                const [sha1a, sha1b, sha1c, sha1d] = yield Promise.all([
                    CryptoWorker.invokeCrypto('sha1', bufferConcats(msgKey, authKey.subarray(x, x + 32))),
                    CryptoWorker.invokeCrypto('sha1', bufferConcats(authKey.subarray(32 + x, 32 + x + 16), msgKey, authKey.subarray(48 + x, 48 + x + 16))),
                    CryptoWorker.invokeCrypto('sha1', bufferConcats(authKey.subarray(64 + x, 64 + x + 32), msgKey)),
                    CryptoWorker.invokeCrypto('sha1', bufferConcats(msgKey, authKey.subarray(96 + x, 96 + x + 32)))
                ]);
                const aesKey = bufferConcats(sha1a.subarray(0, 0 + 8), sha1b.subarray(8, 8 + 12), sha1c.subarray(4, 4 + 12));
                const aesIv = bufferConcats(sha1a.subarray(8, 8 + 12), sha1b.subarray(0, 0 + 8), sha1c.subarray(16, 16 + 4), sha1d.subarray(0, 0 + 8));
                return { aesKey, aesIv };
            }
            const sha2aText = new Uint8Array(52);
            const sha2bText = new Uint8Array(52);
            const promises = [];
            sha2aText.set(msgKey, 0);
            sha2aText.set(authKey.subarray(x, x + 36), 16);
            promises.push(CryptoWorker.invokeCrypto('sha256', sha2aText));
            sha2bText.set(authKey.subarray(40 + x, 40 + x + 36), 0);
            sha2bText.set(msgKey, 36);
            promises.push(CryptoWorker.invokeCrypto('sha256', sha2bText));
            const results = yield Promise.all(promises);
            const aesKey = new Uint8Array(32);
            const aesIv = new Uint8Array(32);
            const sha2a = new Uint8Array(results[0]);
            const sha2b = new Uint8Array(results[1]);
            aesKey.set(sha2a.subarray(0, 8));
            aesKey.set(sha2b.subarray(8, 24), 8);
            aesKey.set(sha2a.subarray(24, 32), 24);
            aesIv.set(sha2b.subarray(0, 8));
            aesIv.set(sha2a.subarray(8, 24), 8);
            aesIv.set(sha2b.subarray(24, 32), 24);
            return { aesKey, aesIv };
        });
    }
    static getMsgKey(authKey, dataWithPadding, incoming, v1) {
        return __awaiter(this, void 0, void 0, function* () {
            if (v1) {
                const hash = yield CryptoWorker.invokeCrypto('sha1', dataWithPadding);
                return hash.subarray(4, 4 + 16);
            }
            const x = incoming ? 8 : 0;
            const msgKeyLargePlain = bufferConcats(authKey.subarray(88 + x, 88 + x + 32), dataWithPadding);
            const msgKeyLarge = yield CryptoWorker.invokeCrypto('sha256', msgKeyLargePlain);
            const msgKey = new Uint8Array(msgKeyLarge).subarray(8, 24);
            return msgKey;
        });
    }
}
