const fs = require('node:fs/promises');
const path = require('node:path');
const {app, ipcMain, session} = require('electron');
const {EXTERNAL_SERVICE_CONFIG, getServicePartition} = require('./multimodalConstants');

const fileId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

module.exports = function registerMediaCache(isAllowed, getViews) {
  const folder = path.join(app.getPath('userData'), 'media_cache');
  const files = require('./mediaFiles')(app.getPath('userData'));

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
    if(action === 'info') return {path: await files('info'), partitions: await partitionSizes()};
    if(action === 'clearPartition') return partitionSizes(id);
    if(action === 'legacy') {
      if(!(await fs.lstat(folder).catch(error => {
        if(error.code !== 'ENOENT') throw error;
      }))?.isDirectory()) return;
      for(const name of id) {
        if(fileId.test(name)) await fs.rm(path.join(folder, name), {force: true});
      }
      if(!(await fs.readdir(folder)).length) await fs.rmdir(folder);
      return;
    }
    return files(action, id, bytes);
  });
};
