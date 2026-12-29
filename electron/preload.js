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
  focusWorkspace:    'ugram-multimodal-focus-workspace',
  setBounds:         'ugram-multimodal-set-bounds',
  setOverlayVisible: 'ugram-multimodal-set-overlay-visible',
  setDrawerInset:    'ugram-multimodal-set-drawer-inset',
  setAccountPopover: 'ugram-multimodal-set-account-popover',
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

const AUTOMATION_CHANNELS = {
  getState:          'ugram-automation-get-state',
  saveRule:          'ugram-automation-save-rule',
  deleteRule:        'ugram-automation-delete-rule',
  toggleRule:        'ugram-automation-toggle-rule',
  setMasterEnabled:  'ugram-automation-set-master-enabled',
  testRule:          'ugram-automation-test-rule',
  clearRuns:         'ugram-automation-clear-runs',
  deleteRun:         'ugram-automation-delete-run',
  pruneRuns:         'ugram-automation-prune-runs',
  clearSeen:         'ugram-automation-clear-seen',
  cancelPendingJob:  'ugram-automation-cancel-pending-job',
  openChat:          'ugram-automation-open-chat',
  listTelegramPeers: 'ugram-automation-list-telegram-peers',
  triggerManual:     'ugram-automation-trigger-manual',
  telegramIncoming:  'ugram-automation-telegram-incoming',
  telegramRequest:   'ugram-automation-telegram-request',
  telegramResponse:  'ugram-automation-telegram-response',
  stateChanged:      'ugram-automation-state-changed'
};

const PIP_CHANNELS = {
  focusMain: 'ugram-pip-focus-main'
};

const platform = process.platform;
const isEmbeddedTelegramView = Array.isArray(process.argv) && process.argv.includes('--ugram-embedded-telegram');
const isPopoverView = Array.isArray(process.argv) && process.argv.includes('--ugram-popover');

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
    isCustomWindow: platform !== 'darwin' && !isEmbeddedTelegramView && !isPopoverView,
    close:          () => ipcRenderer.send(WINDOW_SHELL_CHANNELS.close),
    minimize:       () => ipcRenderer.send(WINDOW_SHELL_CHANNELS.minimize),
    toggleMaximize: () => ipcRenderer.send(WINDOW_SHELL_CHANNELS.toggleMaximize)
  }),
  multimodal: Object.freeze({
    isEmbeddedTelegramView,
    getState:          () => ipcRenderer.invoke(MULTIMODAL_CHANNELS.getState),
    switchMode:        (mode) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.switchMode, mode),
    focusWorkspace:    (mode, accountId) => ipcRenderer.invoke(
      MULTIMODAL_CHANNELS.focusWorkspace,
      accountId !== undefined ? {mode, accountId} : {mode}
    ),
    setBounds:         (rect) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.setBounds, rect),
    setOverlayVisible: (visibleOrOptions) => ipcRenderer.invoke(
      MULTIMODAL_CHANNELS.setOverlayVisible,
      visibleOrOptions && typeof visibleOrOptions === 'object'
        ? {
          ...(visibleOrOptions.open !== undefined ? {open: !!visibleOrOptions.open} : {}),
          ...(visibleOrOptions.hideView !== undefined ? {hideView: !!visibleOrOptions.hideView} : {}),
          ...(visibleOrOptions.rightInset !== undefined ? {rightInset: Number(visibleOrOptions.rightInset) || 0} : {}),
          ...(visibleOrOptions.topInset !== undefined ? {topInset: Number(visibleOrOptions.topInset) || 0} : {}),
          ...(visibleOrOptions.drawerOpen !== undefined ? {drawerOpen: !!visibleOrOptions.drawerOpen} : {})
        }
        : !!visibleOrOptions
    ),
    setDrawerInset:    (rightInset) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.setDrawerInset, Number(rightInset) || 0),
    setAccountPopover: (options) => ipcRenderer.invoke(
      MULTIMODAL_CHANNELS.setAccountPopover,
      options && typeof options === 'object'
        ? {
          ...(options.open !== undefined ? {open: !!options.open} : {}),
          ...(options.x !== undefined ? {x: Number(options.x) || 0} : {}),
          ...(options.y !== undefined ? {y: Number(options.y) || 0} : {}),
          ...(options.width !== undefined ? {width: Number(options.width) || 0} : {}),
          ...(options.height !== undefined ? {height: Number(options.height) || 0} : {})
        }
        : {open: !!options}
    ),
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
  }),
  automation: Object.freeze({
    getState:               () => ipcRenderer.invoke(AUTOMATION_CHANNELS.getState),
    saveRule:               (rule) => ipcRenderer.invoke(AUTOMATION_CHANNELS.saveRule, rule),
    deleteRule:             (ruleId) => ipcRenderer.invoke(AUTOMATION_CHANNELS.deleteRule, ruleId),
    toggleRule:             (ruleId, enabled) => ipcRenderer.invoke(AUTOMATION_CHANNELS.toggleRule, {ruleId, enabled}),
    setMasterEnabled:       (enabled) => ipcRenderer.invoke(AUTOMATION_CHANNELS.setMasterEnabled, !!enabled),
    testRule:               (ruleId, sampleEvent) => ipcRenderer.invoke(AUTOMATION_CHANNELS.testRule, {ruleId, sampleEvent}),
    clearRuns:              () => ipcRenderer.invoke(AUTOMATION_CHANNELS.clearRuns),
    deleteRun:              (runId) => ipcRenderer.invoke(AUTOMATION_CHANNELS.deleteRun, runId),
    pruneRuns:              (options) => ipcRenderer.invoke(AUTOMATION_CHANNELS.pruneRuns, options),
    clearSeen:              (ruleId) => ipcRenderer.invoke(AUTOMATION_CHANNELS.clearSeen, ruleId),
    cancelPendingJob:       (jobId) => ipcRenderer.invoke(AUTOMATION_CHANNELS.cancelPendingJob, jobId),
    openChat:               (peerId, msgId) => ipcRenderer.invoke(AUTOMATION_CHANNELS.openChat, {peerId, msgId}),
    listTelegramPeers:      () => ipcRenderer.invoke(AUTOMATION_CHANNELS.listTelegramPeers),
    triggerManual:          (event) => ipcRenderer.invoke(AUTOMATION_CHANNELS.triggerManual, event),
    reportTelegramIncoming: (message) => ipcRenderer.send(AUTOMATION_CHANNELS.telegramIncoming, message),
    onTelegramRequest:      (listener) => subscribe(AUTOMATION_CHANNELS.telegramRequest, listener),
    sendTelegramResponse:   (payload) => ipcRenderer.send(AUTOMATION_CHANNELS.telegramResponse, payload),
    onStateChange:          (listener) => subscribe(AUTOMATION_CHANNELS.stateChanged, listener)
  })
});
