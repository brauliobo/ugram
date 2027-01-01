import {createCipheriv} from 'node:crypto';
import {sha256} from '../mtproto/crypto';

const BLOCK = 128 * 1024;

function byToken(world, token) {
  const file = [...world.cdn.files.values()].find((item) => item.token.equals(token));
  if(!file) throw new Error('Unknown file token');
  return file;
}

function hashes(file, offset, request) {
  if(file.origin !== request.dcId) throw new Error('Hashes must come from the origin');
  const bytes = file.bytes.slice(offset, offset + BLOCK);
  return bytes.length ? [{_: 'fileHash', offset, limit: bytes.length, hash: sha256(bytes)}] : [];
}

export default {
  'help.getCdnConfig'(params, {world}) {
    return {_: 'cdnConfig', public_keys: [{_: 'cdnPublicKey', dc_id: world.cdn.id, public_key: world.cdn.publicKey}]};
  },
  'upload.getCdnFile'({file_token, offset, limit}, {world, request}) {
    const file = byToken(world, file_token);
    if(request.dcId !== world.cdn.id || request.userId) throw new Error('Expected anonymous CDN session');
    if(!file.available) return {_: 'upload.cdnFileReuploadNeeded', request_token: file.request};
    const start = Number(offset);
    const iv = Buffer.from(file.iv);
    iv.writeUInt32BE(start / 16, 12);
    const cipher = createCipheriv('aes-256-ctr', file.key, iv);
    const bytes = cipher.update(file.bytes.slice(start, start + limit));
    if(file.corrupt) bytes[0] ^= 1;
    return {_: 'upload.cdnFile', bytes};
  },
  'upload.reuploadCdnFile'({file_token, request_token}, {world, request}) {
    const file = byToken(world, file_token);
    if(request.dcId !== file.origin || !file.request.equals(request_token)) throw new Error('Invalid re-upload');
    file.available = true;
    return [];
  },
  'upload.getCdnFileHashes'({file_token, offset}, {world, request}) {
    return hashes(byToken(world, file_token), Number(offset), request);
  },
  'upload.getFileHashes'({location, offset}, {world, request, me, error}) {
    world.files.readWithType(location, error, me);
    return hashes(world.cdn.files.get(String(location.id)), Number(offset), request);
  }
};
