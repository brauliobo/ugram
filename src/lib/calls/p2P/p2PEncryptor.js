/*
 * Originally from:
 * https://github.com/evgeny-nadymov/telegram-react
 * Copyright (C) 2018 Evgeny Nadymov
 * https://github.com/evgeny-nadymov/telegram-react/blob/master/LICENSE
 */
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
import subtle from '@lib/crypto/subtle';
import sha256 from '@lib/crypto/utils/sha256';
const kMaxIncomingPacketSize = 128 * 1024 * 1024;
export default class P2PEncryptor {
    constructor(isOutgoing, p2pKey) {
        this.isOutgoing = isOutgoing;
        this.p2pKey = p2pKey;
        this.type = 'Signaling';
        this.counter = 0;
        this.seqMap = new Map();
    }
    concatSHA256(parts) {
        return sha256(bufferConcats(...parts));
    }
    encryptPrepared(buffer) {
        return __awaiter(this, void 0, void 0, function* () {
            const result = {
                counter: 0, // this.counterFromSeq(this.readSeq(buffer)),
                bytes: new Uint8Array(16 + buffer.length)
            };
            const x = (this.isOutgoing ? 0 : 8) + (this.type === 'Signaling' ? 128 : 0);
            const key = this.p2pKey;
            const msgKeyLarge = yield this.concatSHA256([key.subarray(x + 88, x + 88 + 32), buffer]);
            const msgKey = result.bytes;
            for (let i = 0; i < 16; ++i) {
                msgKey[i] = msgKeyLarge[i + 8];
            }
            const aesKeyIv = yield this.prepareAesKeyIv(key, msgKey, x);
            const bytes = yield this.aesProcessCtr(buffer, buffer.length, aesKeyIv, true);
            result.bytes = new Uint8Array([...result.bytes.subarray(0, 16), ...bytes]);
            return result;
        });
    }
    encryptRawPacket(buffer) {
        const seq = ++this.counter;
        const arr = new ArrayBuffer(4);
        const view = new DataView(arr);
        view.setUint32(0, seq >>> 0, false); // byteOffset = 0; litteEndian = false
        const result = new Uint8Array([...new Uint8Array(arr), ...buffer]);
        return this.encryptPrepared(result);
    }
    prepareAesKeyIv(key, msgKey, x) {
        return __awaiter(this, void 0, void 0, function* () {
            const [sha256a, sha256b] = yield Promise.all([
                this.concatSHA256([
                    msgKey.subarray(0, 16),
                    key.subarray(x, x + 36)
                ]),
                this.concatSHA256([
                    key.subarray(40 + x, 40 + x + 36),
                    msgKey.subarray(0, 16)
                ])
            ]);
            return {
                key: new Uint8Array([
                    ...sha256a.subarray(0, 8),
                    ...sha256b.subarray(8, 8 + 16),
                    ...sha256a.subarray(24, 24 + 8)
                ]),
                iv: new Uint8Array([
                    ...sha256b.subarray(0, 4),
                    ...sha256a.subarray(8, 8 + 8),
                    ...sha256b.subarray(24, 24 + 4)
                ])
            };
        });
    }
    aesProcessCtr(encryptedData_1, dataSize_1, aesKeyIv_1) {
        return __awaiter(this, arguments, void 0, function* (encryptedData, dataSize, aesKeyIv, encrypt = true) {
            const cryptoKey = yield subtle.importKey('raw', aesKeyIv.key, { name: 'AES-CTR' }, false, [encrypt ? 'encrypt' : 'decrypt']);
            const buffer = yield subtle[encrypt ? 'encrypt' : 'decrypt']({
                name: 'AES-CTR',
                counter: aesKeyIv.iv,
                length: aesKeyIv.iv.length * 8
            }, cryptoKey, encryptedData);
            return new Uint8Array(buffer);
        });
    }
    constTimeIsDifferent(a, b, count) {
        let msgKeyEquals = true;
        for (let i = 0; i < count; ++i) {
            if (a[i] !== b[i]) {
                msgKeyEquals = false;
            }
        }
        return !msgKeyEquals;
    }
    decryptRawPacket(buffer) {
        return __awaiter(this, void 0, void 0, function* () {
            if (buffer.length < 21 || buffer.length > kMaxIncomingPacketSize) {
                return;
            }
            const { isOutgoing, type } = this;
            const x = (isOutgoing ? 8 : 0) + (type === 'Signaling' ? 128 : 0);
            const key = this.p2pKey;
            const msgKey = buffer.subarray(0, 16);
            const encryptedData = buffer.subarray(16);
            const encryptedDataSize = buffer.length - 16;
            const aesKeyIv = yield this.prepareAesKeyIv(key, msgKey, x);
            const decryptionBuffer = yield this.aesProcessCtr(encryptedData, encryptedDataSize, aesKeyIv, false);
            const msgKeyLarge = yield this.concatSHA256([
                key.subarray(88 + x, 88 + x + 32),
                decryptionBuffer
            ]);
            if (this.constTimeIsDifferent(msgKeyLarge.subarray(8), msgKey, 16)) {
                return;
            }
            const dataView = new DataView(decryptionBuffer.buffer);
            const seq = dataView.getUint32(0);
            if (this.seqMap.has(seq)) {
                return;
            }
            this.seqMap.set(seq, seq);
            return decryptionBuffer.slice(4);
        });
    }
}
