import {md5} from 'js-md5';
import {randomBytes} from '@helpers/random';
import bufferConcats from '@helpers/bytes/bufferConcats';
import readBlobAsUint8Array from '@helpers/blob/readBlobAsUint8Array';
import cryptoWorker from '@lib/crypto/cryptoMessagePort';

function fileFingerprint({key, iv}) {
  const hash = new DataView(md5.arrayBuffer(bufferConcats(key, iv)));
  return hash.getInt32(0, true) ^ hash.getInt32(4, true);
}

export async function upload(manager, chat, file) {
  const media = {name: file.name, type: file.type, size: file.size, key: randomBytes(32), iv: randomBytes(32)};
  const bytes = await readBlobAsUint8Array(file);
  const encrypted = await cryptoWorker.invokeCrypto('aes-encrypt', bytes, media.key, media.iv);
  const result = await manager.apiFileManager.upload({file: new Blob([encrypted])});
  const input = {
    _: result._ === 'inputFileBig' ? 'inputEncryptedFileBigUploaded' : 'inputEncryptedFileUploaded',
    id: result.id, parts: result.parts, key_fingerprint: fileFingerprint(media)
  };
  if(result._ === 'inputFile') input.md5_checksum = md5(encrypted);
  const remote = await manager.uploadEncryptedFile({peer: chat.peer, file: input});
  return {media, remote};
}

export async function download(manager, {media, remote}) {
  if(remote.key_fingerprint !== fileFingerprint(media) || remote.size !== Math.ceil(media.size / 16) * 16) {
    throw new Error('INVALID_SECRET_FILE');
  }
  const location = {_: 'inputEncryptedFileLocation', id: remote.id, access_hash: remote.access_hash};
  const limit = 512 * 1024;
  const encrypted = new Uint8Array(remote.size);
  for(let offset = 0; offset < remote.size; offset += limit) {
    const {bytes} = await manager.apiFileManager.requestFilePart({location, dcId: remote.dc_id, offset, limit});
    if(bytes.length !== Math.min(limit, remote.size - offset)) throw new Error('INCOMPLETE_SECRET_FILE');
    encrypted.set(bytes, offset);
  }
  const data = await cryptoWorker.invokeCrypto('aes-decrypt', encrypted, media.key, media.iv);
  return new Blob([data.subarray(0, media.size)], {type: 'application/octet-stream'});
}

export function writeMedia(writer, media) {
  writer.storeInt(0x6abd9782);
  writer.storeBytes(new Uint8Array());
  writer.storeInt(0);
  writer.storeInt(0);
  writer.storeString(media.type);
  writer.storeLong(media.size);
  writer.storeBytes(media.key);
  writer.storeBytes(media.iv);
  writer.storeInt(0x1cb5c415);
  writer.storeInt(1);
  writer.storeInt(0x15590068);
  writer.storeString(media.name);
  writer.storeString('');
}

export function readMedia(reader) {
  const type = reader.readInt() >>> 0;
  const photo = type === 0xf1fa8d78;
  const video = type === 0x970c8c0e;
  if(!photo && !video && type !== 0x6abd9782 && type !== 0x7afe8ae2) return;
  reader.fetchBytes();
  reader.readInt();
  reader.readInt();
  if(video) reader.readInt();
  const mime = photo ? 'image/jpeg' : reader.fetchString();
  if(photo || video) {
    reader.readInt();
    reader.readInt();
  }
  const size = type === 0x6abd9782 ? reader.fetchLong() : reader.readInt();
  const key = reader.fetchBytes();
  const iv = reader.fetchBytes();
  if(!Number.isSafeInteger(size) || size <= 0 || key.length !== 32 || iv.length !== 32) {
    throw new Error('INVALID_SECRET_FILE');
  }
  let name = photo ? 'photo.jpg' : video ? 'video.mp4' : 'document';
  if(!photo && !video) {
    if(reader.readInt() !== 0x1cb5c415) throw new Error('INVALID_SECRET_FILE');
    const count = reader.readInt();
    if(count < 0 || count > 32) throw new Error('INVALID_SECRET_FILE');
    for(let i = 0; i < count; i++) {
      const attribute = reader.fetchObject('DocumentAttribute');
      if(attribute._ === 'documentAttributeFilename') name = attribute.file_name;
    }
  }
  return {type: mime, size, key, iv, name, caption: reader.fetchString()};
}
