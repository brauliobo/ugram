const {
  DEFAULT_ACCOUNT_ID,
  EXTERNAL_SERVICE_CONFIG,
  makeViewKey,
  MULTIMODAL_CHANNELS,
  MULTIMODAL_MODES,
  SERVICE_INTERNAL_CHANNELS,
  SHARE_TARGETS,
  VALID_SHARE_TARGETS
} = require('../multimodalConstants');

function refreshMultimodalConfig({
  overrideConstants,
  isDestroyed,
  consoleBuffers,
  views,
  ensureModeAccountStore,
  ensureAccountMeta,
  emitStateChange
}) {
  if(isDestroyed()) {
    return {
      modes:        [...MULTIMODAL_MODES],
      addedModes:   [],
      shareTargets: [...SHARE_TARGETS],
      refreshedAt:  Date.now()
    };
  }

  let fresh = overrideConstants;
  if(!fresh) {
    const resolvedPath = require.resolve('../multimodalConstants');
    delete require.cache[resolvedPath];
    fresh = require('../multimodalConstants');
  }

  if(!Array.isArray(fresh?.MULTIMODAL_MODES) || !fresh?.EXTERNAL_SERVICE_CONFIG || typeof fresh.EXTERNAL_SERVICE_CONFIG !== 'object') {
    throw new Error('Invalid multimodalConstants module during refreshConfig');
  }

  const previousModes = new Set(MULTIMODAL_MODES);
  const addedModes = [];

  MULTIMODAL_MODES.splice(0, MULTIMODAL_MODES.length, ...fresh.MULTIMODAL_MODES);

  for(const existingMode of Object.keys(EXTERNAL_SERVICE_CONFIG)) {
    if(!Object.prototype.hasOwnProperty.call(fresh.EXTERNAL_SERVICE_CONFIG, existingMode)) {
      delete EXTERNAL_SERVICE_CONFIG[existingMode];
    }
  }
  for(const [mode, config] of Object.entries(fresh.EXTERNAL_SERVICE_CONFIG)) {
    EXTERNAL_SERVICE_CONFIG[mode] = config;
  }

  const nextShareTargets = Array.isArray(fresh.SHARE_TARGETS)
    ? fresh.SHARE_TARGETS
    : [...fresh.MULTIMODAL_MODES, 'bridge'];
  SHARE_TARGETS.splice(0, SHARE_TARGETS.length, ...nextShareTargets);
  VALID_SHARE_TARGETS.clear();
  for(const target of nextShareTargets) {
    VALID_SHARE_TARGETS.add(target);
  }

  for(const mode of MULTIMODAL_MODES) {
    if(!previousModes.has(mode)) {
      addedModes.push(mode);
    }

    if(!consoleBuffers[mode]) {
      consoleBuffers[mode] = [];
    }

    const config = EXTERNAL_SERVICE_CONFIG[mode];
    if(config) {
      ensureModeAccountStore(mode);
      const defaultKey = makeViewKey(mode, DEFAULT_ACCOUNT_ID);
      const defaultMeta = ensureAccountMeta(mode, DEFAULT_ACCOUNT_ID);
      if(!views.has(defaultKey)) {
        defaultMeta.title = config.title;
        defaultMeta.url = config.url;
      }
    }
  }

  emitStateChange();

  return {
    modes:        [...MULTIMODAL_MODES],
    addedModes,
    shareTargets: [...SHARE_TARGETS],
    refreshedAt:  Date.now()
  };
}

function registerMultimodalIpc({
  ipcMain,
  getActiveMode,
  getState,
  switchMode,
  focusWorkspace,
  setBounds,
  setOverlayVisible,
  setDrawerInset,
  setAccountPopover,
  navigate,
  reload,
  goBack,
  goForward,
  openExternalView,
  addAccount,
  switchAccount,
  switchTelegramAccount,
  warmTelegramAccounts,
  renameAccount,
  removeAccount,
  findViewBySender,
  ensureAccountMeta,
  emitStateChange,
  getShareHandler,
  pendingDeliveries
}) {
  const registeredHandlers = [];

  if(!ipcMain) {
    return () => {};
  }

  const bindHandle = (channel, handler) => {
    ipcMain.handle(channel, handler);
    registeredHandlers.push(['handle', channel, handler]);
  };

  const bindOn = (channel, handler) => {
    ipcMain.on(channel, handler);
    registeredHandlers.push(['on', channel, handler]);
  };

  bindHandle(MULTIMODAL_CHANNELS.getState, () => getState());
  bindHandle(MULTIMODAL_CHANNELS.switchMode, (_event, mode) => switchMode(mode));
  bindHandle(MULTIMODAL_CHANNELS.focusWorkspace, (_event, payload) => {
    if(payload && typeof payload === 'object') {
      return focusWorkspace(payload.mode || getActiveMode(), payload.accountId);
    }
    return focusWorkspace(payload || getActiveMode());
  });
  bindHandle(MULTIMODAL_CHANNELS.setBounds, (_event, rect) => setBounds(rect));
  bindHandle(MULTIMODAL_CHANNELS.setOverlayVisible, (_event, visible) => setOverlayVisible(visible));
  bindHandle(MULTIMODAL_CHANNELS.setDrawerInset, (_event, rightInset) => setDrawerInset(rightInset));
  bindHandle(MULTIMODAL_CHANNELS.setAccountPopover, (_event, payload) => setAccountPopover(payload));
  bindHandle(MULTIMODAL_CHANNELS.navigate, (_event, payload) => navigate(payload?.target || getActiveMode(), payload?.url));
  bindHandle(MULTIMODAL_CHANNELS.reload, (_event, payload) => reload(payload?.target || getActiveMode(), payload));
  bindHandle(MULTIMODAL_CHANNELS.goBack, (_event, target) => goBack(target || getActiveMode()));
  bindHandle(MULTIMODAL_CHANNELS.goForward, (_event, target) => goForward(target || getActiveMode()));
  bindHandle(MULTIMODAL_CHANNELS.openExternalView, (_event, target) => openExternalView(target || getActiveMode()));
  bindHandle(MULTIMODAL_CHANNELS.addAccount, (_event, payload) => addAccount(payload?.mode || getActiveMode(), payload));
  bindHandle(MULTIMODAL_CHANNELS.switchAccount, (_event, payload) => switchAccount(payload?.mode || getActiveMode(), payload?.accountId, payload));
  bindHandle(MULTIMODAL_CHANNELS.switchTelegramAccount, (_event, payload) => {
    if(payload && typeof payload === 'object') {
      return switchTelegramAccount(payload.accountNumber ?? payload.accountId, payload);
    }
    return switchTelegramAccount(payload);
  });
  bindHandle(MULTIMODAL_CHANNELS.warmTelegramAccounts, (_event, accountNumbers) => warmTelegramAccounts(accountNumbers));
  bindHandle(MULTIMODAL_CHANNELS.renameAccount, (_event, payload) => renameAccount(payload?.mode || getActiveMode(), payload?.accountId, payload?.label));
  bindHandle(MULTIMODAL_CHANNELS.removeAccount, (_event, payload) => removeAccount(payload?.mode || getActiveMode(), payload?.accountId));

  bindOn(SERVICE_INTERNAL_CHANNELS.badge, (event, payload) => {
    const match = findViewBySender(event?.sender);
    if(!match) {
      return;
    }

    const meta = ensureAccountMeta(match.mode, match.accountId);
    meta.unreadCount = Math.max(0, Number.parseInt(payload?.unreadCount, 10) || 0);
    if(typeof payload?.title === 'string' && payload.title) {
      meta.title = payload.title;
    }
    emitStateChange();
  });

  bindOn(SERVICE_INTERNAL_CHANNELS.share, (event, payload) => {
    const match = findViewBySender(event?.sender);
    const shareHandler = getShareHandler();
    if(!match || typeof shareHandler !== 'function') {
      return;
    }

    Promise.resolve(shareHandler({
      ...payload,
      source:          match.mode,
      sourceAccountId: match.accountId,
      target:          payload?.target || 'telegram'
    })).catch((error) => {
      console.warn('Failed to handle shortcut share from service:', error);
    });
  });

  bindOn(SERVICE_INTERNAL_CHANNELS.receiveShareResult, (_event, payload) => {
    const resolver = pendingDeliveries.get(payload?.requestId);
    if(resolver) {
      resolver(payload?.result);
    }
  });

  bindOn(SERVICE_INTERNAL_CHANNELS.notificationClick, (event) => {
    const match = findViewBySender(event?.sender);
    if(!match) {
      return;
    }

    void focusWorkspace(match.mode, match.accountId).catch((error) => {
      console.warn(`Failed to focus workspace from notification click (${match.mode}:${match.accountId}):`, error);
    });
  });

  return () => {
    for(const [kind, channel, handler] of registeredHandlers) {
      if(kind === 'handle') {
        ipcMain.removeHandler?.(channel);
      } else {
        ipcMain.removeListener?.(channel, handler);
      }
    }
    registeredHandlers.length = 0;
  };
}

module.exports = {
  refreshMultimodalConfig,
  registerMultimodalIpc
};
