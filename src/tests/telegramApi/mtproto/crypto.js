import {createCipheriv, createDecipheriv, createHash, randomBytes} from 'node:crypto';
import {strict as assert} from 'node:assert';

export const sha1 = (...parts) => createHash('sha1').update(Buffer.concat(parts)).digest();
export const sha256 = (...parts) => createHash('sha256').update(Buffer.concat(parts)).digest();
export const xor = (a, b) => a.map((byte, i) => byte ^ b[i]);

export function padded(data, minimum = 0) {
  return Buffer.concat([data, randomBytes(minimum + (16 - (data.length + minimum) % 16) % 16)]);
}

export function ige(data, key, iv, decrypt = false) {
  assert.equal(data.length % 16, 0);
  const aes = (decrypt ? createDecipheriv : createCipheriv)('aes-256-ecb', key, null);
  aes.setAutoPadding(false);
  let previous = iv.subarray(0, 16);
  let other = iv.subarray(16);
  if(decrypt) [previous, other] = [other, previous];
  const result = Buffer.alloc(data.length);
  for(let i = 0; i < data.length; i += 16) {
    const block = data.subarray(i, i + 16);
    previous = xor(aes.update(xor(block, previous)), other);
    result.set(previous, i);
    other = block;
  }
  aes.final();
  return result;
}

function messageKey(key, data, x) {
  return sha256(key.subarray(88 + x, 120 + x), data).subarray(8, 24);
}

function crypt(key, msgKey, data, decrypt) {
  const x = decrypt ? 0 : 8;
  const a = sha256(msgKey, key.subarray(x, x + 36));
  const b = sha256(key.subarray(x + 40, x + 76), msgKey);
  const combine = (first, second) => Buffer.concat([
    first.subarray(0, 8), second.subarray(8, 24), first.subarray(24)
  ]);
  return ige(data, combine(a, b), combine(b, a), decrypt);
}

export function open(key, packet) {
  const msgKey = packet.subarray(8, 24);
  const data = crypt(key, msgKey, packet.subarray(24), true);
  assert.ok(messageKey(key, data, 0).equals(msgKey), 'wrong client message key');
  return data;
}

export function seal(key, data, alter = (plain) => plain) {
  const plain = padded(data, 12);
  const msgKey = messageKey(key, plain, 8);
  return Buffer.concat([sha1(key).subarray(-8), msgKey, crypt(key, msgKey, alter(plain), false)]);
}
