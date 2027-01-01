import {strict as assert} from 'node:assert';
import {constants, createDiffieHellman, generateKeyPairSync, privateDecrypt, randomBytes} from 'node:crypto';
import {Reader, Writer, encode} from '../codec';
import {PRIME_HEX} from '../world/srp';
import {unixTime} from '../world/login';
import {ige, padded, sha1, sha256, xor} from './crypto';

const p = Buffer.from('494c553b', 'hex');
const q = Buffer.from('53911073', 'hex');
const pq = Buffer.from('17ed48941a08f981', 'hex');

export function identity() {
  const {publicKey, privateKey} = generateKeyPairSync('rsa', {modulusLength: 2048});
  const {n, e} = publicKey.export({format: 'jwk'});
  const modulus = Buffer.from(n, 'base64url');
  const exponent = Buffer.from(e, 'base64url');
  const writer = new Writer();
  writer.buffer(modulus);
  writer.buffer(exponent);
  return {
    privateKey,
    publicKey: {modulus: modulus.toString('hex'), exponent: exponent.toString('hex')},
    fingerprint: sha1(writer.result).readBigInt64LE(12)
  };
}

function readInner(privateKey, encrypted) {
  const rsa = privateDecrypt({key: privateKey, padding: constants.RSA_NO_PADDING}, encrypted);
  const payload = rsa.subarray(32);
  const key = xor(rsa.subarray(0, 32), sha256(payload));
  const plain = ige(payload, key, Buffer.alloc(32), true);
  const data = plain.subarray(0, 192).reverse();
  assert.ok(sha256(key, data).equals(plain.subarray(192)), 'invalid RSA_PAD hash');
  return new Reader(data).object('P_Q_inner_data', 'req_DH_params');
}

export class Exchange {
  steps = [];

  constructor(dc, nonce) {
    this.dc = dc;
    this.tamper = dc.tamper;
    dc.tamper = undefined;
    dc.exchanges.push(this);
    this.nonces = {nonce, server_nonce: randomBytes(16)};
  }

  check({nonce, server_nonce}) {
    assert.ok(Buffer.from(nonce).equals(this.nonces.nonce));
    assert.ok(this.nonces.server_nonce.equals(server_nonce));
  }

  answer({method, params, resultType}) {
    this.steps.push(method);
    const response = this[method](params);
    return encode(resultType, {...response, ...this.nonces});
  }

  req_pq_multi() {
    return {_: 'resPQ', pq, server_public_key_fingerprints: [this.dc.fingerprint]};
  }

  req_DH_params(params) {
    this.check(params);
    assert.equal(BigInt(params.public_key_fingerprint), this.dc.fingerprint);
    assert.ok(p.equals(params.p) && q.equals(params.q));
    const inner = readInner(this.dc.privateKey, params.encrypted_data);
    this.check(inner);
    assert.ok(p.equals(inner.p) && q.equals(inner.q) && pq.equals(inner.pq));
    this.dcId = inner.dc;
    const n = this.newNonce = Buffer.from(inner.new_nonce);
    const s = this.nonces.server_nonce;
    const hash = sha1(s, n);
    this.key = Buffer.concat([sha1(n, s), hash.subarray(0, 12)]);
    this.iv = Buffer.concat([hash.subarray(12), sha1(n, n), n.subarray(0, 4)]);
    this.dh = createDiffieHellman(Buffer.from(PRIME_HEX, 'hex'), 3);
    const g_a = this.dh.generateKeys();
    const dh_prime = this.dh.getPrime();
    if(this.tamper === 'prime') dh_prime[255] ^= 2;
    if(this.tamper === 'publicValue') g_a.fill(0).fill(1, 255);
    const data = encode('Server_DH_inner_data', {
      _: 'server_DH_inner_data', ...this.nonces, g: 3, dh_prime, g_a, server_time: unixTime()
    });
    const encrypted_answer = ige(padded(Buffer.concat([sha1(data), data])), this.key, this.iv);
    return {_: 'server_DH_params_ok', encrypted_answer};
  }

  set_client_DH_params(params) {
    this.check(params);
    const data = ige(params.encrypted_data, this.key, this.iv, true);
    const reader = new Reader(data.subarray(20));
    const inner = reader.object('Client_DH_Inner_Data', 'set_client_DH_params');
    this.check(inner);
    assert.ok(sha1(data.subarray(20, 20 + reader.offset)).equals(data.subarray(0, 20)));
    const key = this.dh.computeSecret(inner.g_b);
    const hash = sha1(key);
    const salt = xor(this.newNonce.subarray(0, 8), this.nonces.server_nonce);
    const proof = sha1(this.newNonce, Buffer.of(1), hash.subarray(0, 8)).subarray(-16);
    const id = hash.subarray(-8).toString('hex');
    if(this.tamper === 'proof') {
      proof[0] ^= 1;
      this.dc.rejectedId = id;
    }
    this.dc.keys.set(id, {key, salt, dcId: this.dcId});
    return {_: 'dh_gen_ok', new_nonce_hash1: proof};
  }
}
