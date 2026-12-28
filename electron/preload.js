const {contextBridge, ipcRenderer} = require('electron');

// Sandboxed preloads cannot import application modules, so these channel names must stay local.
const WINDOW_SHELL_CHANNELS = {
  close:          'ugram-window-close',
  minimize:       'ugram-window-minimize',
  toggleMaximize: 'ugram-window-toggle-maximize'
};

const MULTIMODAL_CHANNELS = {
  getState:          'ugram-multimodal-get-state',
  switchMode:        'ugram-multimodal-switch-mode',
  setBounds:         'ugram-multimodal-set-bounds',
  setOverlayVisible: 'ugram-multimodal-set-overlay-visible',
  navigate:          'ugram-multimodal-navigate',
  reload:            'ugram-multimodal-reload',
  goBack:            'ugram-multimodal-go-back',
  goForward:         'ugram-multimodal-go-forward',
  openExternalView:  'ugram-multimodal-open-external-view',
  addAccount:        'ugram-multimodal-add-account',
  switchAccount:     'ugram-multimodal-switch-account',
  renameAccount:     'ugram-multimodal-rename-account',
  removeAccount:     'ugram-multimodal-remove-account',
  stateChanged:      'ugram-multimodal-state-changed'
};

const BRIDGE_CHANNELS = {
  share:        'ugram-bridge-share',
  getHistory:   'ugram-bridge-get-history',
  clearHistory: 'ugram-bridge-clear-history',
  deliver:      'ugram-bridge-deliver',
  incoming:     'ugram-bridge-incoming',
  updated:      'ugram-bridge-updated'
};

const PIP_CHANNELS = {
  focusMain: 'ugram-pip-focus-main'
};

const platform = process.platform;
const isEmbeddedTelegramView = Array.isArray(process.argv) && process.argv.includes('--ugram-embedded-telegram');

function subscribe(channel, listener) {
  if(typeof listener !== 'function') {
    return () => {};
  }

  const wrapped = (_event, payload) => listener(payload);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

contextBridge.exposeInMainWorld('electronHelpers', {
  openExternal:         (url) => ipcRenderer.send('ugram-open-external', url),
  setContentProtection: (enabled) => ipcRenderer.send('ugram-content-protection', !!enabled),
  windowControls:       Object.freeze({
    platform,
    isCustomWindow: platform !== 'darwin' && !isEmbeddedTelegramView,
    close:          () => ipcRenderer.send(WINDOW_SHELL_CHANNELS.close),
    minimize:       () => ipcRenderer.send(WINDOW_SHELL_CHANNELS.minimize),
    toggleMaximize: () => ipcRenderer.send(WINDOW_SHELL_CHANNELS.toggleMaximize)
  }),
  multimodal: Object.freeze({
    isEmbeddedTelegramView,
    getState:          () => ipcRenderer.invoke(MULTIMODAL_CHANNELS.getState),
    switchMode:        (mode) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.switchMode, mode),
    setBounds:         (rect) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.setBounds, rect),
    setOverlayVisible: (visible) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.setOverlayVisible, !!visible),
    navigate:          (target, url) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.navigate, {target, url}),
    reload:            (target, options) => ipcRenderer.invoke(
      MULTIMODAL_CHANNELS.reload,
      {target, ...(typeof options === 'boolean' ? {ignoreCache: options} : (options || {}))}
    ),
    goBack:            (target) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.goBack, target),
    goForward:         (target) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.goForward, target),
    openExternalView:  (target) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.openExternalView, target),
    addAccount:        (mode, options) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.addAccount, {mode, ...(options || {})}),
    switchAccount:     (mode, accountId) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.switchAccount, {mode, accountId}),
    renameAccount:     (mode, accountId, label) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.renameAccount, {mode, accountId, label}),
    removeAccount:     (mode, accountId) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.removeAccount, {mode, accountId}),
    onStateChange:     (listener) => subscribe(MULTIMODAL_CHANNELS.stateChanged, listener)
  }),
  bridge: Object.freeze({
    share:        (payload) => ipcRenderer.invoke(BRIDGE_CHANNELS.share, payload),
    getHistory:   (options) => ipcRenderer.invoke(
      BRIDGE_CHANNELS.getHistory,
      typeof options === 'number' ? {limit: options} : options
    ),
    clearHistory: () => ipcRenderer.invoke(BRIDGE_CHANNELS.clearHistory),
    deliver:      (payloadOrId, target, opts) => ipcRenderer.invoke(
      BRIDGE_CHANNELS.deliver,
      typeof payloadOrId === 'string'
        ? {id: payloadOrId, ...(target ? {target} : {}), ...(opts || {})}
        : payloadOrId
    ),
    onIncoming:   (listener) => subscribe(BRIDGE_CHANNELS.incoming, listener),
    onUpdate:     (listener) => subscribe(BRIDGE_CHANNELS.updated, listener)
  }),
  pip: Object.freeze({
    supported:       true,
    focusMainWindow: () => ipcRenderer.send(PIP_CHANNELS.focusMain)
  })
});
