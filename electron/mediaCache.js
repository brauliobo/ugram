const fs = require('node:fs/promises');
const path = require('node:path');
const {app, ipcMain, session, shell} = require('electron');
const {EXTERNAL_SERVICE_CONFIG, getServicePartition} = require('./multimodalConstants');

const fileId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

module.exports = function registerMediaCache(isAllowed, getViews) {
  const folder = path.join(app.getPath('userData'), 'media_cache');
  const ready = fs.mkdir(folder, {recursive: true, mode: 0o700});

  async function partitionSizes(clear) {
    const views = getViews();
    return Promise.all(Object.values(EXTERNAL_SERVICE_CONFIG).map(async({mode, title}) => {
      const sizes = await Promise.all(views[mode].accounts.map(async({id}) => {
        const target = session.fromPartition(getServicePartition(mode, id));
        if(clear === mode) await target.clearCache();
        return target.getCacheSize();
      }));
      return {mode, title, size: sizes.reduce((sum, size) => sum + size, 0)};
    }));
  }

  ipcMain.handle('media-cache', async({senderFrame}, action, id, bytes) => {
    if(!senderFrame || senderFrame.parent || !isAllowed(senderFrame.url)) throw new Error('Invalid media client');
    await ready;
    if(action === 'info') return {path: folder, partitions: await partitionSizes()};
    if(action === 'clearPartition') return partitionSizes(id);
    if(action === 'open') return shell.openPath(folder);
    if(action === 'list') return (await fs.readdir(folder)).filter(name => fileId.test(name));
    if(typeof id !== 'string' || !fileId.test(id)) throw new Error('Invalid media id');
    const file = path.join(folder, id);
    if(action === 'write') return fs.writeFile(file, new Uint8Array(bytes), {flag: 'wx', mode: 0o600});
    if(action === 'delete') return fs.rm(file, {force: true});
    if(action !== 'read') throw new Error('Invalid media operation');
    try {
      return await fs.readFile(file);
    } catch(error) {
      if(error.code !== 'ENOENT') throw error;
    }
  });
};
