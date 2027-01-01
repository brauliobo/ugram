import {generateKeyPairSync, randomBytes} from 'node:crypto';

export function redirectDocument(world, document, {corrupt = false, unknownDc = false} = {}) {
  world.cdn ??= {
    id: 203,
    files: new Map(),
    publicKey: generateKeyPairSync('rsa', {modulusLength: 2048}).publicKey.export({type: 'pkcs1', format: 'pem'})
  };
  world.cdn.files.set(String(document.id), {
    token: randomBytes(32), key: randomBytes(32), iv: randomBytes(16),
    request: randomBytes(32), available: false, corrupt, unknownDc
  });
}

export function redirectFile(world, location, origin, bytes) {
  const file = world.cdn.files.get(String(location.id));
  Object.assign(file, {origin, bytes});
  return {
    _: 'upload.fileCdnRedirect',
    dc_id: file.unknownDc ? world.cdn.id + 1 : world.cdn.id,
    file_token: file.token,
    encryption_key: file.key,
    encryption_iv: file.iv,
    file_hashes: []
  };
}
