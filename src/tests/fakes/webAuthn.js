import {createHash, generateKeyPairSync, randomBytes, sign} from 'node:crypto';

const sha256 = (data) => createHash('sha256').update(data).digest();
const toBuffer = (value) => Buffer.from(value instanceof ArrayBuffer ? new Uint8Array(value) : value);
const toArrayBuffer = (bytes) => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
};
const b64uEncode = (value) => Buffer.from(value instanceof ArrayBuffer ? new Uint8Array(value) : value).toString('base64url');
const b64uDecode = (value) => toArrayBuffer(Buffer.from(String(value), 'base64url'));

const uint32be = (value) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value >>> 0, 0);
  return bytes;
};
const uint16be = (value) => {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16BE(value & 0xffff, 0);
  return bytes;
};

function cborMap(entries) {
  const parts = [Buffer.from([0xa0 + entries.length])];
  for(const [k, v] of entries) {
    parts.push(cborValue(k), cborValue(v));
  }
  return Buffer.concat(parts);
}

function cborValue(value) {
  if(typeof value === 'number') {
    if(value >= 0) {
      if(value < 24) return Buffer.from([value]);
      if(value < 256) return Buffer.from([0x18, value]);
      return Buffer.concat([Buffer.from([0x19]), uint16be(value)]);
    }
    const n = -1 - value;
    return n < 24 ? Buffer.from([0x20 + n]) : Buffer.from([0x38, n]);
  }
  if(typeof value === 'string') {
    const bytes = Buffer.from(value, 'utf8');
    return Buffer.concat([bytes.length < 24 ? Buffer.from([0x60 + bytes.length]) : Buffer.from([0x78, bytes.length]), bytes]);
  }
  if(Buffer.isBuffer(value) || value instanceof Uint8Array) {
    const bytes = Buffer.from(value);
    if(bytes.length < 24) return Buffer.concat([Buffer.from([0x40 + bytes.length]), bytes]);
    if(bytes.length < 256) return Buffer.concat([Buffer.from([0x58, bytes.length]), bytes]);
    return Buffer.concat([Buffer.from([0x59]), uint16be(bytes.length), bytes]);
  }
  if(Array.isArray(value)) {
    return Buffer.concat([Buffer.from([0x80 + value.length]), ...value.map(cborValue)]);
  }
  if(value && typeof value === 'object') {
    return cborMap(Object.entries(value));
  }
  throw new Error(`Unsupported CBOR value: ${typeof value}`);
}

function coseEc2PublicKey(publicKey) {
  const jwk = publicKey.export({format: 'jwk'});
  return cborMap([
    [1, 2],
    [3, -7],
    [-1, 1],
    [-2, Buffer.from(jwk.x, 'base64url')],
    [-3, Buffer.from(jwk.y, 'base64url')]
  ]);
}

export class AuthenticatorResponse {
  constructor(clientDataJSON) {
    this.clientDataJSON = clientDataJSON;
  }
}

export class AuthenticatorAssertionResponse extends AuthenticatorResponse {
  constructor({clientDataJSON, authenticatorData, signature, userHandle}) {
    super(clientDataJSON);
    this.authenticatorData = authenticatorData;
    this.signature = signature;
    this.userHandle = userHandle ?? null;
  }
}

export class AuthenticatorAttestationResponse extends AuthenticatorResponse {
  constructor({clientDataJSON, attestationObject, authenticatorData, publicKey, publicKeyAlgorithm = -7}) {
    super(clientDataJSON);
    this.attestationObject = attestationObject;
    this.#authenticatorData = authenticatorData;
    this.#publicKey = publicKey;
    this.#publicKeyAlgorithm = publicKeyAlgorithm;
  }
  #authenticatorData;
  #publicKey;
  #publicKeyAlgorithm;
  getTransports() {
    return ['internal'];
  }
  getAuthenticatorData() {
    return this.#authenticatorData;
  }
  getPublicKey() {
    return this.#publicKey;
  }
  getPublicKeyAlgorithm() {
    return this.#publicKeyAlgorithm;
  }
}

export class PublicKeyCredential {
  type = 'public-key';
  authenticatorAttachment = 'platform';

  constructor({id, rawId, response, clientExtensionResults = {}}) {
    this.id = id;
    this.rawId = rawId;
    this.response = response;
    this.#clientExtensionResults = clientExtensionResults;
  }
  #clientExtensionResults;

  getClientExtensionResults() {
    return this.#clientExtensionResults;
  }

  toJSON() {
    const response = this.response instanceof AuthenticatorAttestationResponse ? {
      clientDataJSON: b64uEncode(this.response.clientDataJSON),
      authenticatorData: b64uEncode(this.response.getAuthenticatorData()),
      attestationObject: b64uEncode(this.response.attestationObject),
      transports: this.response.getTransports()
    } : {
      clientDataJSON: b64uEncode(this.response.clientDataJSON),
      authenticatorData: b64uEncode(this.response.authenticatorData),
      signature: b64uEncode(this.response.signature),
      ...(this.response.userHandle && {userHandle: b64uEncode(this.response.userHandle)})
    };
    return {
      id: this.id,
      rawId: b64uEncode(this.rawId),
      type: this.type,
      authenticatorAttachment: this.authenticatorAttachment,
      clientExtensionResults: this.getClientExtensionResults(),
      response
    };
  }

  static isUserVerifyingPlatformAuthenticatorAvailable() {
    return Promise.resolve(true);
  }

  static isConditionalMediationAvailable() {
    return Promise.resolve(true);
  }

  static parseRequestOptionsFromJSON(optionsJSON) {
    if(!optionsJSON || typeof optionsJSON.challenge !== 'string') {
      throw new TypeError('PublicKeyCredentialRequestOptionsJSON requires challenge');
    }
    return {
      ...optionsJSON,
      challenge: b64uDecode(optionsJSON.challenge),
      ...(Array.isArray(optionsJSON.allowCredentials) && {
        allowCredentials: optionsJSON.allowCredentials.map((cred) => ({
          ...cred,
          id: b64uDecode(cred.id)
        }))
      })
    };
  }

  static parseCreationOptionsFromJSON(optionsJSON) {
    if(!optionsJSON || typeof optionsJSON.challenge !== 'string' || !optionsJSON.user?.id) {
      throw new TypeError('PublicKeyCredentialCreationOptionsJSON requires challenge and user.id');
    }
    return {
      ...optionsJSON,
      challenge: b64uDecode(optionsJSON.challenge),
      user: {
        ...optionsJSON.user,
        id: b64uDecode(optionsJSON.user.id)
      },
      ...(Array.isArray(optionsJSON.excludeCredentials) && {
        excludeCredentials: optionsJSON.excludeCredentials.map((cred) => ({
          ...cred,
          id: b64uDecode(cred.id)
        }))
      })
    };
  }
}

export const webAuthn = {
  credentials: [],
  reset() {
    this.credentials = [];
  },
  /** Creates a platform ES256 credential on the virtual authenticator and returns `{id, publicKey}` for the relying party. */
  createCredential({rpId = 'localhost', userHandle, id} = {}) {
    const rawId = id ? Buffer.from(id, 'base64url') : randomBytes(16);
    const credId = id ?? rawId.toString('base64url');
    const {privateKey, publicKey} = generateKeyPairSync('ec', {namedCurve: 'prime256v1'});
    this.credentials.push({
      id: credId,
      rawId,
      rpId,
      userHandle: userHandle !== undefined ? Buffer.from(String(userHandle)) : undefined,
      privateKey,
      publicKey,
      signCount: 0
    });
    return {id: credId, publicKey};
  }
};

function matchesRpAndAllowList(cred, rpId, allowCredentials) {
  if(cred.rpId !== rpId) return false;
  if(!allowCredentials?.length) return true;
  return allowCredentials.some((desc) => toBuffer(desc.id).equals(cred.rawId));
}

function createCredentialsContainer() {
  return {
    async get({publicKey, signal} = {}) {
      if(signal?.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError');
      }
      if(!publicKey) {
        throw new TypeError('publicKey options are required');
      }
      const rpId = publicKey.rpId ?? location.hostname;
      const cred = webAuthn.credentials.find((item) => matchesRpAndAllowList(item, rpId, publicKey.allowCredentials));
      if(!cred) {
        throw new DOMException('No matching passkey credential.', 'NotAllowedError');
      }
      ++cred.signCount;
      const clientData = Buffer.from(JSON.stringify({
        type: 'webauthn.get',
        challenge: b64uEncode(publicKey.challenge),
        origin: location.origin,
        crossOrigin: false
      }));
      const flags = 0x01 | (publicKey.userVerification === 'discouraged' ? 0 : 0x04) | 0x08 | 0x10;
      const authenticatorData = Buffer.concat([sha256(rpId), Buffer.from([flags]), uint32be(cred.signCount)]);
      const signature = sign('sha256', Buffer.concat([authenticatorData, sha256(clientData)]), cred.privateKey);
      return new PublicKeyCredential({
        id: cred.id,
        rawId: toArrayBuffer(cred.rawId),
        response: new AuthenticatorAssertionResponse({
          clientDataJSON: toArrayBuffer(clientData),
          authenticatorData: toArrayBuffer(authenticatorData),
          signature: toArrayBuffer(signature),
          userHandle: cred.userHandle ? toArrayBuffer(cred.userHandle) : null
        })
      });
    },

    async create({publicKey, signal} = {}) {
      if(signal?.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError');
      }
      if(!publicKey) {
        throw new TypeError('publicKey options are required');
      }
      const rpId = publicKey.rp?.id ?? location.hostname;
      if(publicKey.excludeCredentials?.some((desc) => webAuthn.credentials.some((c) => c.rpId === rpId && toBuffer(desc.id).equals(c.rawId)))) {
        throw new DOMException('Credential already registered.', 'InvalidStateError');
      }
      const rawId = randomBytes(16);
      const id = rawId.toString('base64url');
      const {privateKey, publicKey: ecPublicKey} = generateKeyPairSync('ec', {namedCurve: 'prime256v1'});
      const userHandle = toBuffer(publicKey.user.id);
      webAuthn.credentials.push({id, rawId, rpId, userHandle, privateKey, publicKey: ecPublicKey, signCount: 0});

      const clientData = Buffer.from(JSON.stringify({
        type: 'webauthn.create',
        challenge: b64uEncode(publicKey.challenge),
        origin: location.origin,
        crossOrigin: false
      }));
      const flags = 0x01 | (publicKey.authenticatorSelection?.userVerification === 'discouraged' ? 0 : 0x04) | 0x08 | 0x10 | 0x40;
      const aaguid = Buffer.alloc(16);
      const coseKey = coseEc2PublicKey(ecPublicKey);
      const authenticatorData = Buffer.concat([
        sha256(rpId),
        Buffer.from([flags]),
        uint32be(0),
        aaguid,
        uint16be(rawId.length),
        rawId,
        coseKey
      ]);
      const attestationObject = cborMap([
        ['fmt', 'none'],
        ['attStmt', cborMap([])],
        ['authData', authenticatorData]
      ]);
      const spki = ecPublicKey.export({type: 'spki', format: 'der'});
      return new PublicKeyCredential({
        id,
        rawId: toArrayBuffer(rawId),
        response: new AuthenticatorAttestationResponse({
          clientDataJSON: toArrayBuffer(clientData),
          attestationObject: toArrayBuffer(attestationObject),
          authenticatorData: toArrayBuffer(authenticatorData),
          publicKey: toArrayBuffer(spki)
        })
      });
    }
  };
}

export function installWebAuthn() {
  webAuthn.reset();
  vi.stubGlobal('PublicKeyCredential', PublicKeyCredential);
  vi.stubGlobal('AuthenticatorResponse', AuthenticatorResponse);
  vi.stubGlobal('AuthenticatorAssertionResponse', AuthenticatorAssertionResponse);
  vi.stubGlobal('AuthenticatorAttestationResponse', AuthenticatorAttestationResponse);
  Object.defineProperty(navigator, 'credentials', {
    configurable: true,
    value: createCredentialsContainer()
  });
  return webAuthn;
}
