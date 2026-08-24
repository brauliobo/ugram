const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('electronHelpers', {
  openExternal: (url) => ipcRenderer.send('ugram-open-external', url),
  setContentProtection: (enabled) => ipcRenderer.send('ugram-content-protection', !!enabled)
});
