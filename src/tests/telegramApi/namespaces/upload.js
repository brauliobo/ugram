import {redirectFile} from '../world/cdn';
import {makeJpeg} from '../world/mediaBytes';
import {groupCallsOf} from '../world/groupCalls';
import {mediaOf} from '../world/media';
import {stickersOf} from '../world/stickers';

const KB = 1024;

export default {
  'upload.getWebFile'({location, offset, limit}, {world}) {
    if(location._ !== 'inputWebFileGeoPointLocation') throw new Error('Expected a map thumbnail request');
    const bytes = makeJpeg({width: location.w * location.scale, height: location.h * location.scale});
    return {
      _: 'upload.webFile',
      size: bytes.length,
      mime_type: 'image/jpeg',
      file_type: {_: 'storage.fileJpeg'},
      mtime: world.now,
      bytes: bytes.slice(offset, offset + limit)
    };
  },

  'upload.getFile'({location, offset, limit, pFlags}, {server, world, me, error, request}) {
    if(location._ === 'inputEncryptedFileLocation') {
      const other = server.secretDevice;
      if(String(location.id) !== String(other.file.id) || String(location.access_hash) !== other.file.access_hash) {
        throw error('LOCATION_INVALID');
      }
      const bytes = other.encryptedFile.subarray(Number(offset), Number(offset) + limit);
      return {_: 'upload.file', type: {_: 'storage.fileUnknown'}, mtime: world.now, bytes};
    }
    if(location?._ === 'inputGroupCallStream') {
      return {
        _: 'upload.file',
        type: {_: 'storage.fileMp4'},
        mtime: world.now,
        bytes: groupCallsOf(server).readStreamPart(location, me, error)
      };
    }

    if(location?._ === 'inputStickerSetThumb') {
      const entry = stickersOf(world).getByInput(location.stickerset);
      const doc = entry?.cover ?? entry?.documents[0];
      if(!doc) {
        throw error('LOCATION_INVALID');
      }
      const {bytes, fileType} = world.files.readWithType({
        _: 'inputDocumentFileLocation',
        id: doc.id,
        access_hash: doc.access_hash,
        file_reference: doc.file_reference,
        thumb_size: ''
      }, error, me);
      return {
        _: 'upload.file',
        type: fileType,
        mtime: world.now,
        bytes: bytes.slice(Number(offset), Number(offset) + limit)
      };
    }

    const {bytes, fileType} = world.files.readWithType(location, error, me);
    if(pFlags?.cdn_supported && world.cdn?.files.has(String(location.id))) {
      return redirectFile(world, location, request.dcId, bytes);
    }
    if(Number(offset) < 0 || Number(offset) % KB) {
      throw error('OFFSET_INVALID');
    }
    if(limit <= 0 || limit % KB || limit > 1024 * KB) {
      throw error('LIMIT_INVALID');
    }

    return {
      _: 'upload.file',
      type: fileType,
      mtime: world.now,
      bytes: bytes.slice(Number(offset), Number(offset) + limit)
    };
  },

  'upload.saveFilePart'({file_id, file_part, bytes}, {world, me, error}) {
    return mediaOf(world).savePart({userId: me, fileId: file_id, partIndex: file_part, big: false, bytes}, error);
  },

  'upload.saveBigFilePart'({file_id, file_part, file_total_parts, bytes}, {world, me, error}) {
    return mediaOf(world).savePart({userId: me, fileId: file_id, partIndex: file_part, totalParts: file_total_parts, big: true, bytes}, error);
  }
};
