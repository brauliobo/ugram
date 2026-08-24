/*
 * TdE2E MessageEncryption primitives — port of tdlib/tde2e/td/e2e/MessageEncryption.cpp.
 * Spec: src/lib/calls/e2e/notes/messageEncryption.md.
 *
 * Four public ops (all symmetric, same KDF):
 *   encryptData / decryptData   — message payload, with random padding + AES-CBC.
 *   encryptHeader / decryptHeader — fixed 32-byte header, keyed off msg_id from a payload.
 *
 * Test vectors at e2e/tests/vectors.ts test the deterministic-padding variant
 * (we don't have known-good random outputs, by definition).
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
import { aesCbcDecrypt, aesCbcEncrypt, concatBytes, constantTimeEqual, hmacSha256, hmacSha512, int32LeToBytes, randomBytes } from './crypto';
const MIN_PADDING = 16;
const KDF_LABEL_ENCRYPT_DATA = 'tde2e_encrypt_data';
const KDF_LABEL_ENCRYPT_HEADER = 'tde2e_encrypt_header';
const textEncoder = new TextEncoder();
// HMAC-SHA512(secret, UTF-8(label)) — 64 bytes. Label is a literal string,
// no null terminator, no length prefix.
function kdfExpand(secret, label) {
    return hmacSha512(secret, textEncoder.encode(label));
}
// Extract AES-256 key (32B) + IV (16B) from the first 48 bytes of a hash.
function calcAesCbcStateFromHash(hash) {
    if (hash.length < 48)
        throw new Error(`hash too short for AES-CBC state: ${hash.length}`);
    return { key: hash.subarray(0, 32), iv: hash.subarray(32, 48) };
}
// Random prefix; first byte holds total prefix length (16..31 typical).
// Used by encryptData in production.
function genRandomPrefix(dataSize, minPadding = MIN_PADDING) {
    const paddedSize = ((minPadding + 15 + dataSize) & ~15) - dataSize;
    const prefix = randomBytes(paddedSize);
    prefix[0] = paddedSize;
    return prefix;
}
// Zero-filled prefix; first byte = length. Used by tests to match C++ vectors.
function genDeterministicPrefix(dataSize, minPadding = MIN_PADDING) {
    const paddedSize = ((minPadding + 15 + dataSize) & ~15) - dataSize;
    const prefix = new Uint8Array(paddedSize);
    prefix[0] = paddedSize;
    return prefix;
}
// Shared core: takes the already-generated prefix.
function encryptDataCore(prefix, data, secret, extraData) {
    return __awaiter(this, void 0, void 0, function* () {
        const padded = concatBytes(prefix, data); // 16-aligned
        const largeSecret = yield kdfExpand(secret, KDF_LABEL_ENCRYPT_DATA);
        const encryptSecret = largeSecret.subarray(0, 32);
        const hmacSecret = largeSecret.subarray(32, 64);
        // tail = padded || extraData || LE_int32(extraData.length)
        const tail = concatBytes(padded, extraData, int32LeToBytes(extraData.length));
        const largeMsgId = yield hmacSha256(hmacSecret, tail);
        const msgId = largeMsgId.subarray(0, 16);
        const hash = yield hmacSha512(encryptSecret, msgId);
        const { key, iv } = calcAesCbcStateFromHash(hash);
        const encrypted = aesCbcEncrypt(key, iv, padded);
        return { output: concatBytes(msgId, encrypted), largeMsgId };
    });
}
// Production encryption: random padding.
export function encryptData(data, secret, extraData = new Uint8Array(0)) {
    return encryptDataCore(genRandomPrefix(data.length), data, secret, extraData);
}
// Deterministic variant — matches C++ encrypt_data_with_deterministic_padding,
// used by test vectors. Do NOT use in production.
export function encryptDataDeterministic(data, secret, extraData = new Uint8Array(0)) {
    return encryptDataCore(genDeterministicPrefix(data.length), data, secret, extraData);
}
export function decryptData(encryptedData_1, secret_1) {
    return __awaiter(this, arguments, void 0, function* (encryptedData, secret, extraData = new Uint8Array(0)) {
        if (encryptedData.length < 16 || encryptedData.length % 16 !== 0) {
            throw new Error(`invalid encrypted data length: ${encryptedData.length}`);
        }
        const msgId = encryptedData.subarray(0, 16);
        const ciphertext = encryptedData.subarray(16);
        const largeSecret = yield kdfExpand(secret, KDF_LABEL_ENCRYPT_DATA);
        const encryptSecret = largeSecret.subarray(0, 32);
        const hmacSecret = largeSecret.subarray(32, 64);
        const hash = yield hmacSha512(encryptSecret, msgId);
        const { key, iv } = calcAesCbcStateFromHash(hash);
        const decrypted = aesCbcDecrypt(key, iv, ciphertext);
        // Verify MAC by recomputing it from the plaintext we just decrypted.
        const tail = concatBytes(decrypted, extraData, int32LeToBytes(extraData.length));
        const expectedLargeMsgId = yield hmacSha256(hmacSecret, tail);
        const expectedMsgId = expectedLargeMsgId.subarray(0, 16);
        if (!constantTimeEqual(msgId, expectedMsgId)) {
            throw new Error('MAC verification failed');
        }
        const prefixSize = decrypted[0];
        if (prefixSize < MIN_PADDING || prefixSize > decrypted.length) {
            throw new Error(`invalid padding size: ${prefixSize}`);
        }
        return { output: decrypted.subarray(prefixSize), largeMsgId: expectedLargeMsgId };
    });
}
export function encryptHeader(header, encryptedMessage, secret) {
    return __awaiter(this, void 0, void 0, function* () {
        if (header.length !== 32)
            throw new Error(`header must be 32 bytes, got ${header.length}`);
        if (encryptedMessage.length < 16)
            throw new Error('encrypted message too short for msg_id');
        const msgId = encryptedMessage.subarray(0, 16);
        const largeKey = yield kdfExpand(secret, KDF_LABEL_ENCRYPT_HEADER);
        const encryptionKey = largeKey.subarray(0, 32);
        const hash = yield hmacSha512(encryptionKey, msgId);
        const { key, iv } = calcAesCbcStateFromHash(hash);
        return aesCbcEncrypt(key, iv, header);
    });
}
export function decryptHeader(encryptedHeader, encryptedMessage, secret) {
    return __awaiter(this, void 0, void 0, function* () {
        if (encryptedHeader.length !== 32) {
            throw new Error(`header must be 32 bytes, got ${encryptedHeader.length}`);
        }
        if (encryptedMessage.length < 16)
            throw new Error('encrypted message too short for msg_id');
        const msgId = encryptedMessage.subarray(0, 16);
        const largeKey = yield kdfExpand(secret, KDF_LABEL_ENCRYPT_HEADER);
        const encryptionKey = largeKey.subarray(0, 32);
        const hash = yield hmacSha512(encryptionKey, msgId);
        const { key, iv } = calcAesCbcStateFromHash(hash);
        return aesCbcDecrypt(key, iv, encryptedHeader);
    });
}
