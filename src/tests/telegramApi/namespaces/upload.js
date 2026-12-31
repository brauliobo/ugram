const KB = 1024;

export default {
  'upload.getFile'({location, offset, limit}, {world, error}) {
    const bytes = world.files.read(location, error);
    if(Number(offset) % KB) {
      throw error('OFFSET_INVALID');
    }
    if(limit % KB || limit > 1024 * KB) {
      throw error('LIMIT_INVALID');
    }

    return {
      _: 'upload.file',
      type: {_: 'storage.fileUnknown'},
      mtime: world.now,
      bytes: bytes.slice(Number(offset), Number(offset) + limit)
    };
  }
};
