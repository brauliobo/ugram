import {mediaOf} from '../world/media';

const KB = 1024;

export default {
  'upload.getFile'({location, offset, limit}, {world, me, error}) {
    const {bytes, fileType} = world.files.readWithType(location, error, me);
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
