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
  addAccount:            'ugram-multimodal-add-account',
  switchAccount:         'ugram-multimodal-switch-account',
  switchTelegramAccount: 'ugram-multimodal-switch-telegram-account',
  warmTelegramAccounts:  'ugram-multimodal-warm-telegram-accounts',
  renameAccount:         'ugram-multimodal-rename-account',
  removeAccount:         'ugram-multimodal-remove-account',
  stateChanged:          'ugram-multimodal-state-changed'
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

const DESKTOP_PREFS_CHANNELS = {
  get: 'ugram-desktop-get-prefs',
  set: 'ugram-desktop-set-prefs'
};

const NATIVE_DOWNLOADS_CHANNELS = {
  getDownloadsDir:    'ugram-downloads-get-dir',
  setDownloadsDir:    'ugram-downloads-set-dir',
  chooseDownloadsDir: 'ugram-downloads-choose-dir',
  saveFileAs:         'ugram-downloads-save-as',
  saveToDownloads:    'ugram-downloads-save-to-dir',
  openFile:           'ugram-downloads-open-file',
  showInFolder:       'ugram-downloads-show-in-folder',
  getHistory:         'ugram-downloads-get-history',
  progress:           'ugram-downloads-progress',
  completed:          'ugram-downloads-completed'
};

const SPELLCHECK_CHANNELS = {
  getState:              'ugram-spellcheck-get-state',
  getAvailableLanguages: 'ugram-spellcheck-get-available-languages',
  getLanguages:          'ugram-spellcheck-get-languages',
  setLanguages:          'ugram-spellcheck-set-languages',
  setEnabled:            'ugram-spellcheck-set-enabled',
  addWord:               'ugram-spellcheck-add-word'
};

const PROXY_CHANNELS = {
  getState:    'ugram-proxy-get-state',
  setEnabled:  'ugram-proxy-set-enabled',
  setActive:   'ugram-proxy-set-active',
  saveProxy:   'ugram-proxy-save-proxy',
  deleteProxy: 'ugram-proxy-delete-proxy',
  testProxy:   'ugram-proxy-test-proxy'
};

const AUTO_UPDATE_CHANNELS = {
  check: 'ugram-update-check',
  apply: 'ugram-update-apply'
};

const POPOUT_CHANNELS = {
  openChat:  'ugram-popout-open-chat',
  openMedia: 'ugram-popout-open-media',
  closeAll:  'ugram-popout-close-all',
  list:      'ugram-popout-list'
};

const MEDIA_TRANSCODE_CHANNELS = {
  isAvailable:   'ugram-media-transcode-available',
  createSession: 'ugram-media-transcode-create',
  closeSession:  'ugram-media-transcode-close',
  rangeRequest:  'ugram-media-transcode-range-request'
};

const SYSTEM_LOCALE_CHANNELS = {
  getSync: 'ugram-system-locale-get-sync',
  get:     'ugram-system-locale-get'
};

let cachedSystemLocaleFormatting = null;
function readSystemLocaleFormattingSync() {
  if(cachedSystemLocaleFormatting) {
    return cachedSystemLocaleFormatting;
  }
  try {
    const result = ipcRenderer.sendSync?.(SYSTEM_LOCALE_CHANNELS.getSync);
    if(result && typeof result === 'object') {
      cachedSystemLocaleFormatting = Object.freeze({
        locale: typeof result.locale === 'string' && result.locale ? result.locale : null,
        hourCycle: result.hourCycle === 'h12' || result.hourCycle === 'h23' ? result.hourCycle : null,
        platform: typeof result.platform === 'string' ? result.platform : platform,
        source: typeof result.source === 'string' ? result.source : 'electron'
      });
      return cachedSystemLocaleFormatting;
    }
  } catch(_err) {
    // Fallback to renderer Intl detection when sync IPC is unavailable.
  }
  return null;
}

const platform = process.platform;
const isEmbeddedTelegramView = Array.isArray(process.argv) && process.argv.includes('--ugram-embedded-telegram');
const isPopoverView = Array.isArray(process.argv) && process.argv.includes('--ugram-popover');
const isPopoutView = Array.isArray(process.argv) && process.argv.includes('--ugram-popout');

function subscribe(channel, listener) {
  if(typeof listener !== 'function') {
    return () => {};
  }

  const wrapped = (_event, payload) => listener(payload);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

contextBridge.exposeInMainWorld('electronHelpers', {
  mediaCache:           (action, id, bytes) => ipcRenderer.invoke('media-cache', action, id, bytes),
  openExternal:         (url) => ipcRenderer.send('ugram-open-external', url),
  setContentProtection: (enabled) => ipcRenderer.send('ugram-content-protection', !!enabled),
  windowControls:       Object.freeze({
    platform,
    isCustomWindow: platform !== 'darwin' && !isEmbeddedTelegramView && !isPopoverView && !isPopoutView,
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
    addAccount:            (mode, options) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.addAccount, {mode, ...(options || {})}),
    switchAccount:         (mode, accountId) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.switchAccount, {mode, accountId}),
    switchTelegramAccount: (accountNumber, options) => ipcRenderer.invoke(
      MULTIMODAL_CHANNELS.switchTelegramAccount,
      {
        accountNumber,
        ...(options && typeof options === 'object' ? {
          ...(options.preserveHash !== undefined ? {preserveHash: !!options.preserveHash} : {}),
          ...(typeof options.hash === 'string' ? {hash: options.hash} : {}),
          ...(options.switchMode !== undefined ? {switchMode: !!options.switchMode} : {}),
          ...(options.focus !== undefined ? {focus: !!options.focus} : {})
        } : {})
      }
    ),
    warmTelegramAccounts:  (accountNumbers) => ipcRenderer.invoke(
      MULTIMODAL_CHANNELS.warmTelegramAccounts,
      Array.isArray(accountNumbers) ? accountNumbers : []
    ),
    renameAccount:         (mode, accountId, label) => ipcRenderer.invoke(MULTIMODAL_CHANNELS.renameAccount, {mode, accountId, label}),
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
  }),
  desktopPrefs: Object.freeze({
    get: () => ipcRenderer.invoke(DESKTOP_PREFS_CHANNELS.get),
    set: (patch) => ipcRenderer.invoke(
      DESKTOP_PREFS_CHANNELS.set,
      patch && typeof patch === 'object' ? patch : {}
    )
  }),
  downloads: Object.freeze({
    getDownloadsDir:    () => ipcRenderer.invoke(NATIVE_DOWNLOADS_CHANNELS.getDownloadsDir),
    setDownloadsDir:    (dir) => ipcRenderer.invoke(NATIVE_DOWNLOADS_CHANNELS.setDownloadsDir, dir),
    chooseDownloadsDir: () => ipcRenderer.invoke(NATIVE_DOWNLOADS_CHANNELS.chooseDownloadsDir),
    saveFileAs:         (options) => ipcRenderer.invoke(NATIVE_DOWNLOADS_CHANNELS.saveFileAs, options),
    saveToDownloads:    (options) => ipcRenderer.invoke(NATIVE_DOWNLOADS_CHANNELS.saveToDownloads, options),
    openFile:           (filePath) => ipcRenderer.invoke(NATIVE_DOWNLOADS_CHANNELS.openFile, filePath),
    showInFolder:       (filePath) => ipcRenderer.invoke(NATIVE_DOWNLOADS_CHANNELS.showInFolder, filePath),
    getHistory:         () => ipcRenderer.invoke(NATIVE_DOWNLOADS_CHANNELS.getHistory),
    onProgress:         (listener) => subscribe(NATIVE_DOWNLOADS_CHANNELS.progress, listener),
    onCompleted:        (listener) => subscribe(NATIVE_DOWNLOADS_CHANNELS.completed, listener)
  }),
  spellcheck: Object.freeze({
    getState:              () => ipcRenderer.invoke(SPELLCHECK_CHANNELS.getState),
    getAvailableLanguages: () => ipcRenderer.invoke(SPELLCHECK_CHANNELS.getAvailableLanguages),
    getLanguages:          () => ipcRenderer.invoke(SPELLCHECK_CHANNELS.getLanguages),
    setLanguages:          (languages) => ipcRenderer.invoke(
      SPELLCHECK_CHANNELS.setLanguages,
      Array.isArray(languages) ? languages : []
    ),
    setEnabled:            (enabled) => ipcRenderer.invoke(SPELLCHECK_CHANNELS.setEnabled, !!enabled),
    addWord:               (word) => ipcRenderer.invoke(SPELLCHECK_CHANNELS.addWord, word)
  }),
  proxy: Object.freeze({
    getState:    () => ipcRenderer.invoke(PROXY_CHANNELS.getState),
    setEnabled:  (enabled) => ipcRenderer.invoke(PROXY_CHANNELS.setEnabled, !!enabled),
    setActive:   (proxyId) => ipcRenderer.invoke(PROXY_CHANNELS.setActive, proxyId),
    saveProxy:   (proxy) => ipcRenderer.invoke(PROXY_CHANNELS.saveProxy, proxy),
    deleteProxy: (proxyId) => ipcRenderer.invoke(PROXY_CHANNELS.deleteProxy, proxyId),
    testProxy:   (target, options) => (options !== undefined
      ? ipcRenderer.invoke(PROXY_CHANNELS.testProxy, target, options)
      : ipcRenderer.invoke(PROXY_CHANNELS.testProxy, target))
  }),
  popout: Object.freeze({
    openChat:  (payload) => ipcRenderer.invoke(POPOUT_CHANNELS.openChat, payload),
    openMedia: (payload) => ipcRenderer.invoke(POPOUT_CHANNELS.openMedia, payload),
    closeAll:  () => ipcRenderer.invoke(POPOUT_CHANNELS.closeAll),
    list:      () => ipcRenderer.invoke(POPOUT_CHANNELS.list)
  }),
  mediaTranscode: Object.freeze({
    isAvailable:    () => ipcRenderer.invoke(MEDIA_TRANSCODE_CHANNELS.isAvailable),
    createSession:  (options) => ipcRenderer.invoke(MEDIA_TRANSCODE_CHANNELS.createSession, options),
    closeSession:   (sessionId) => ipcRenderer.invoke(MEDIA_TRANSCODE_CHANNELS.closeSession, sessionId),
    onRangeRequest: (listener) => subscribe(MEDIA_TRANSCODE_CHANNELS.rangeRequest, listener)
  }),
  locale: Object.freeze({
    getSystemFormatting: () => readSystemLocaleFormattingSync(),
    refreshSystemFormatting: () => ipcRenderer.invoke(SYSTEM_LOCALE_CHANNELS.get)
  }),
  updater: Object.freeze({
    check: () => ipcRenderer.invoke(AUTO_UPDATE_CHANNELS.check),
    apply: () => ipcRenderer.invoke(AUTO_UPDATE_CHANNELS.apply)
  })
});
