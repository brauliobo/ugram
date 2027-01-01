import {Authorizer} from '@lib/mtproto/authorizer';
import {RSAKeysManager} from '@lib/mtproto/rsaKeysManager';
import base64ToBytes from '@helpers/string/base64ToBytes';
import bytesToHex from '@helpers/bytes/bytesToHex';

async function parseKey(pem) {
  const match = /^-----BEGIN (RSA )?PUBLIC KEY-----([\s\S]+)-----END \1PUBLIC KEY-----$/.exec(pem.trim());
  if(!match) throw new Error('Invalid CDN public key');
  let bytes = base64ToBytes(match[2]);
  if(match[1]) {
    const length = bytes.length;
    const outer = length + 20;
    const inner = length + 1;
    bytes = new Uint8Array([
      48, 130, outer >> 8, outer & 255, 48, 13, 6, 9, 42, 134, 72, 134, 247, 13, 1, 1, 1, 5, 0,
      3, 130, inner >> 8, inner & 255, 0, ...bytes
    ]);
  }
  const key = await crypto.subtle.importKey('spki', bytes, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, true, ['verify']);
  const {n, e} = await crypto.subtle.exportKey('jwk', key);
  if(key.algorithm.modulusLength !== 2048 || e !== 'AQAB') throw new Error('Unsupported CDN public key');
  return {modulus: bytesToHex(base64ToBytes(n)), exponent: bytesToHex(base64ToBytes(e))};
}

export async function connectCdn(manager, dcId) {
  const config = await manager.appAccountManager.getCdnConfig();
  const keys = config.public_keys.filter((key) => key.dc_id === dcId);
  if(!keys.length) throw new Error('Unknown CDN data center');
  const rsaKeys = new RSAKeysManager(await Promise.all(keys.map((key) => parseKey(key.public_key))));
  await rsaKeys.prepare();
  const {dcConfigurator, timeManager, networkerFactory} = manager;
  const authorizer = new Authorizer({dcConfigurator, timeManager, rsaKeys});
  const {authKey, serverSalt} = await authorizer.auth(dcId, false);
  const networker = networkerFactory.getNetworker({
    dcId, authKey, permAuthKey: authKey, serverSalt, isFileDownload: true, isCdn: true
  });
  networker.changeTransport(dcConfigurator.chooseServer(dcId, 'cdn', 'websocket'));
  networker.onDrain = () => {
    manager.cdnNetworkers.delete(dcId);
    manager.onNetworkerDrain(networker);
  };
  return networker;
}
