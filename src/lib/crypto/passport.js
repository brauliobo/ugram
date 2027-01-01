import {md5} from 'js-md5';
import {randomBytes, nextRandomUint} from '@helpers/random';
import bufferConcats from '@helpers/bytes/bufferConcats';
import bytesCmpConstTime from '@helpers/bytes/bytesCmpConstTime';
import base64ToBytes from '@helpers/string/base64ToBytes';
import subtle from '@lib/crypto/subtle';
import {aesCbcDecrypt, aesCbcEncrypt} from '@lib/crypto/utils/aesCbc';
import {decryptLocalData, encryptLocalData} from '@lib/crypto/utils/aesLocal';
import pbkdf2 from '@lib/crypto/utils/pbkdf2';
import sha256 from '@lib/crypto/utils/sha256';

const encode = (value) => new TextEncoder().encode(value);
const base64 = (bytes) => btoa(String.fromCharCode(...bytes));
const checksum = (bytes) => bytes.reduce((sum, byte) => sum + byte, 0) % 255;

async function sha512(...parts) {
  return new Uint8Array(await subtle.digest('SHA-512', bufferConcats(...parts)));
}

function generateSecret() {
  const bytes = randomBytes(32);
  bytes[0] = (bytes[0] + 494 - checksum(bytes)) % 255;
  return bytes;
}

function crypt(operation, material, bytes) {
  return operation(material.subarray(0, 32), material.subarray(32, 48), bytes);
}

function readSecret(material, bytes) {
  const secret = crypt(aesCbcDecrypt, material, bytes);
  if(secret.length !== 32 || checksum(secret) !== 239) throw new Error('PASSPORT_SECRET_INVALID');
  return secret;
}

async function passwordKey(password, {_, salt}) {
  switch(_) {
    case 'securePasswordKdfAlgoPBKDF2HMACSHA512iter100000':
      return pbkdf2(encode(password), salt, 100000);
    case 'securePasswordKdfAlgoSHA512':
      return sha512(salt, encode(password), salt);
    default:
      throw new Error('PASSPORT_ALGORITHM_INVALID');
  }
}

async function useMaster(password, settings, callback) {
  let secret;
  if(settings) {
    const key = await passwordKey(password, settings.secure_algo);
    try {
      secret = readSecret(key, settings.secure_secret);
    } finally {
      key.fill(0);
    }
  } else {
    secret = generateSecret();
  }
  try {
    const id = new DataView((await sha256(secret)).buffer).getBigInt64(0, true).toString();
    if(settings && id !== String(settings.secure_secret_id)) throw new Error('PASSPORT_SECRET_INVALID');
    return await callback(secret, id);
  } finally {
    secret.fill(0);
  }
}

async function secureSettings(password, algorithm, secret, id) {
  const algo = {...algorithm, salt: bufferConcats(algorithm.salt, randomBytes(32))};
  const key = await passwordKey(password, algo);
  try {
    return {
      _:                'secureSecretSettings',
      secure_algo:      algo,
      secure_secret:    crypt(aesCbcEncrypt, key, secret),
      secure_secret_id: id
    };
  } finally {
    key.fill(0);
  }
}

function unlock(password, settings, algorithm) {
  return useMaster(password, settings, async(secret, id) => {
    const key = await subtle.generateKey({name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
    const session = {id, key, encryptedData: (await encryptLocalData({key, data: secret})).value};
    const created = !settings && await secureSettings(password, algorithm, secret, id);
    return {session, created};
  });
}

function rewrap(password, settings, newPassword, algorithm) {
  return useMaster(password, settings, (secret, id) => secureSettings(newPassword, algorithm, secret, id));
}

async function withSecret(session, callback) {
  const secret = new Uint8Array((await decryptLocalData(session)).value);
  try {
    return await callback(secret);
  } finally {
    secret.fill(0);
  }
}

async function seal(bytes) {
  const secret = generateSecret();
  const padding = 47 + nextRandomUint(8) % 209;
  const prefix = randomBytes(padding - (padding + bytes.length) % 16);
  prefix[0] = prefix.length;
  const padded = bufferConcats(prefix, bytes);
  const hash = await sha256(padded);
  const data = crypt(aesCbcEncrypt, await sha512(secret, hash), padded);
  return {data, hash, secret};
}

async function encrypt(session, value, file) {
  const bytes = file ? new Uint8Array(await value.arrayBuffer()) : encode(JSON.stringify(value));
  const sealed = await seal(bytes);
  const {data, hash} = sealed;
  const secret = await withSecret(session, async(master) =>
    crypt(aesCbcEncrypt, await sha512(master, hash), sealed.secret));
  if(file) return {blob: new Blob([data]), md5_checksum: md5(data), file_hash: hash, secret};
  return {_: 'secureData', data, data_hash: hash, secret};
}

async function valueSecret(master, item) {
  return readSecret(await sha512(master, item.data_hash || item.file_hash), item.secret);
}

async function decrypt(session, item, fileBytes) {
  const secret = await withSecret(session, (master) => valueSecret(master, item));
  const hash = item.data_hash || item.file_hash;
  const padded = crypt(aesCbcDecrypt, await sha512(secret, hash), fileBytes || item.data);
  if(!bytesCmpConstTime(await sha256(padded), hash) || padded[0] < 32 || padded[0] > padded.length) {
    throw new Error('PASSPORT_DATA_INVALID');
  }
  const bytes = padded.subarray(padded[0]);
  if(fileBytes) return new Blob([bytes], {type: 'image/jpeg'});
  try {
    return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
  } catch {
    throw new Error('PASSPORT_DATA_INVALID');
  }
}

function serviceKey(pem) {
  const der = base64ToBytes(pem.replace(/-----(BEGIN|END) (RSA )?PUBLIC KEY-----|\s/g, ''));
  const length = (n) => [0x82, n >> 8, n & 255];
  const spki = pem.includes('BEGIN RSA PUBLIC KEY') ? bufferConcats([
    0x30, ...length(der.length + 20), 0x30, 13, 6, 9, 42, 134, 72, 134, 247, 13, 1, 1, 1, 5, 0,
    3, ...length(der.length + 1), 0
  ], der) : der;
  return subtle.importKey('spki', spki, {name: 'RSA-OAEP', hash: 'SHA-1'}, false, ['encrypt']);
}

async function credentials(session, request, selected) {
  const key = await serviceKey(request.publicKey);
  const secureData = {};
  await withSecret(session, async(master) => {
    const file = async(item) => ({
      file_hash: base64(item.file_hash),
      secret:    base64(await valueSecret(master, item))
    });
    for(const {name, value, slots} of selected) {
      if(value.plain_data) continue;
      const details = secureData[name] = {};
      if(value.data) {
        details.data = {
          data_hash: base64(value.data.data_hash),
          secret:    base64(await valueSecret(master, value.data))
        };
      }
      for(const slot of slots) {
        const item = value[slot];
        details[slot] = Array.isArray(item) ? await Promise.all(item.map(file)) : await file(item);
      }
    }
  });
  const json = JSON.stringify({secure_data: secureData, ...request.challenge});
  const {data, hash, secret} = await seal(encode(json));
  const wrapped = await subtle.encrypt('RSA-OAEP', key, secret);
  return {_: 'secureCredentialsEncrypted', data, hash, secret: new Uint8Array(wrapped)};
}

export const passportCrypto = {
  'passport-rewrap':      rewrap,
  'passport-unlock':      unlock,
  'passport-encrypt':     encrypt,
  'passport-decrypt':     decrypt,
  'passport-credentials': credentials
};
