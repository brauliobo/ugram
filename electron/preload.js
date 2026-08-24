const {contextBridge, ipcRenderer} = require('electron');

// Sandboxed preloads cannot import application modules, so these channel names must stay local.
const WINDOW_SHELL_CHANNELS = {
  close:          'ugram-window-close',
  minimize:       'ugram-window-minimize',
  toggleMaximize: 'ugram-window-toggle-maximize'
};
const platform = process.platform;

contextBridge.exposeInMainWorld('electronHelpers', {
  openExternal: (url) => ipcRenderer.send('ugram-open-external', url),
  setContentProtection: (enabled) => ipcRenderer.send('ugram-content-protection', !!enabled),
  windowControls: Object.freeze({
    platform,
    isCustomWindow: platform !== 'darwin',
    close:         () => ipcRenderer.send(WINDOW_SHELL_CHANNELS.close),
    minimize:      () => ipcRenderer.send(WINDOW_SHELL_CHANNELS.minimize),
    toggleMaximize: () => ipcRenderer.send(WINDOW_SHELL_CHANNELS.toggleMaximize)
  })
});
