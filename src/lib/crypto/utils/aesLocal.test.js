import {describe, expect, it} from 'vitest';
import {decryptLocalData, encryptLocalData} from '@lib/crypto/utils/aesLocal';

async function generateAesGcmKey() {
  return crypto.subtle.generateKey(
    {name: 'AES-GCM', length: 256},
    true,
    ['encrypt', 'decrypt']
  );
}

describe('aesLocal', () => {
  it('round-trips plaintext with a real WebCrypto AES-GCM key', async() => {
    const key = await generateAesGcmKey();
    const plaintext = new TextEncoder().encode(JSON.stringify({hello: 'ugram', count: 42}));

    const encrypted = await encryptLocalData({key, data: plaintext});
    expect(encrypted.value).toBeInstanceOf(Uint8Array);
    expect(encrypted.transferables).toEqual([encrypted.value.buffer]);

    const decrypted = await decryptLocalData({key, encryptedData: encrypted.value});
    expect(decrypted.value.byteLength).toBe(plaintext.byteLength);
    expect(decrypted.transferables).toEqual([decrypted.value]);
    expect(Array.from(new Uint8Array(decrypted.value))).toEqual(Array.from(plaintext));
    expect(new TextDecoder().decode(decrypted.value)).toBe(JSON.stringify({hello: 'ugram', count: 42}));
  });

  it('rejects decryption when using a different AES-GCM key', async() => {
    const keyA = await generateAesGcmKey();
    const keyB = await generateAesGcmKey();
    const plaintext = new TextEncoder().encode('secret local payload');

    const encrypted = await encryptLocalData({key: keyA, data: plaintext});

    await expect(
      decryptLocalData({key: keyB, encryptedData: encrypted.value})
    ).rejects.toThrow();
  });

  it('prefixes ciphertext with a 12-byte IV compatible with WebCrypto AES-GCM', async() => {
    const key = await generateAesGcmKey();
    const plaintext = new TextEncoder().encode('layout-check');

    const encrypted = await encryptLocalData({key, data: plaintext});
    const combined = encrypted.value;
    const iv = combined.slice(0, 12);
    const ciphertext = combined.slice(12);

    // 12-byte IV + plaintext + 16-byte GCM authentication tag
    expect(iv.byteLength).toBe(12);
    expect(ciphertext.byteLength).toBe(plaintext.byteLength + 16);

    const rawDecrypted = await crypto.subtle.decrypt(
      {name: 'AES-GCM', iv},
      key,
      ciphertext
    );
    expect(Array.from(new Uint8Array(rawDecrypted))).toEqual(Array.from(plaintext));
  });
});
