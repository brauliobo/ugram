const {
  APP_TITLE,
  attachPipWindowSupport,
  sanitizeAppTitle
} = require('../pipWindow');
const {
  buildTelegramAccountUrl,
  createBaseWebPreferences,
  DEFAULT_TELEGRAM_ACCOUNT_NUMBER,
  getUsableWebContents,
  isWindowUsable,
  makeViewKey,
  MULTIMODAL_CHANNELS,
  normalizeTelegramAccountNumber
} = require('../multimodalConstants');
const {resolveCrossWorkspaceLink} = require('../serviceNavigation');
const {disposeView, getNavigationFlags} = require('./sessionPermissions');

function createTelegramViewsManager({
  mainWindow,
  WebContentsView,
  session,
  isDev,
  iconPath,
  telegramUrl,
  telegramPreloadPath,
  isAllowedTelegramNavigation,
  openExternal,
  routeCrossLink,
  attachConsoleCapture,
  shortcutHandlers,
  accountPopover,
  attachMetaListeners
}) {
  const hasIsolatedTelegramView = typeof telegramUrl === 'string' && telegramUrl.trim().length > 0;
  const views = new Map();
  const mountedKeys = new Set();
  const pipSupports = new Map();
  const metas = new Map();
  let activeAccountNumber = DEFAULT_TELEGRAM_ACCOUNT_NUMBER;

  function resolveAccountSlot(accountNumberOrId) {
    if(accountNumberOrId === undefined || accountNumberOrId === null || accountNumberOrId === '') {
      return activeAccountNumber;
    }
    return normalizeTelegramAccountNumber(accountNumberOrId);
  }

  function ensureMeta(accountNumber = activeAccountNumber) {
    const slot = resolveAccountSlot(accountNumber);
    if(!metas.has(slot)) {
      metas.set(slot, {
        mode:          'telegram',
        accountNumber: slot,
        title:         APP_TITLE,
        url:           hasIsolatedTelegramView ? buildTelegramAccountUrl(telegramUrl, slot) : '',
        unreadCount:   0,
        loading:       false
      });
    }
    return metas.get(slot);
  }

  ensureMeta(DEFAULT_TELEGRAM_ACCOUNT_NUMBER);

  function ensureView(accountNumber = activeAccountNumber, options = {}) {
    if(!hasIsolatedTelegramView) {
      return null;
    }

    const slot = resolveAccountSlot(accountNumber);
    const viewKey = makeViewKey('telegram', String(slot));
    const existing = views.get(viewKey);
    if(getUsableWebContents(existing)) {
      return existing;
    }

    const view = new WebContentsView({
      webPreferences: createBaseWebPreferences(isDev, {
        session:             session?.defaultSession,
        preload:             telegramPreloadPath,
        additionalArguments: ['--ugram-embedded-telegram']
      })
    });

    const wc = view.webContents;
    if(typeof wc.setAudioMuted === 'function') {
      wc.setAudioMuted(false);
    }

    const lockTelegramZoom = () => {
      wc.setZoomLevel?.(0);
      wc.setZoomFactor?.(1);
      wc.setVisualZoomLevelLimits?.(1, 1)?.catch?.(() => {});
    };
    lockTelegramZoom();
    wc.on?.('did-finish-load', lockTelegramZoom);
    attachConsoleCapture('telegram', wc);
    shortcutHandlers.bindWorkspaceShortcutInput(wc, 'telegram');
    wc.on?.('focus', () => {
      if(accountPopover.isOpen()) {
        accountPopover.close();
      }
    });

    const routeOrOpenExternal = (url) => {
      if(!resolveCrossWorkspaceLink(url)) {
        openExternal?.(url);
        return;
      }
      void routeCrossLink(url, {sourceMode: 'telegram'}).then((handled) => {
        if(!handled) {
          openExternal?.(url);
        }
      }).catch(() => {
        openExternal?.(url);
      });
    };

    const pipSupport = attachPipWindowSupport({
      webContents:  wc,
      isDev,
      iconPath,
      openExternal: routeOrOpenExternal
    });
    if(pipSupport) {
      pipSupports.set(viewKey, pipSupport);
    }

    wc.on?.('will-navigate', (event, url) => {
      if(typeof isAllowedTelegramNavigation !== 'function' || isAllowedTelegramNavigation(url)) {
        return;
      }
      event.preventDefault();
      routeOrOpenExternal(url);
    });

    const targetUrl = buildTelegramAccountUrl(telegramUrl, slot, options);
    const meta = ensureMeta(slot);
    meta.url = targetUrl;
    attachMetaListeners(wc, meta, {isTelegram: true});

    views.set(viewKey, view);
    view.setVisible?.(false);
    wc.setBackgroundThrottling?.(slot !== activeAccountNumber);

    if(typeof wc.loadURL === 'function') {
      Promise.resolve(wc.loadURL(targetUrl)).catch((error) => {
        console.warn(`Failed to load Telegram view (${targetUrl}):`, error);
      });
    }

    return view;
  }

  function warmAccounts(accountNumbers) {
    if(!hasIsolatedTelegramView) {
      return {
        warmedAccounts: [],
        activeAccountNumber
      };
    }

    const input = Array.isArray(accountNumbers) ? accountNumbers : [];
    const seen = new Set();
    const warmedAccounts = [];

    for(const raw of input) {
      let slot;
      try {
        slot = normalizeTelegramAccountNumber(raw);
      } catch(_error) {
        continue;
      }
      if(seen.has(slot)) {
        continue;
      }
      seen.add(slot);
      if(ensureView(slot)) {
        warmedAccounts.push(slot);
      }
    }

    return {
      warmedAccounts,
      activeAccountNumber
    };
  }

  function getView(accountNumber = activeAccountNumber, {createIfMissing = false} = {}) {
    if(!hasIsolatedTelegramView) {
      return null;
    }
    const slot = resolveAccountSlot(accountNumber);
    if(createIfMissing) {
      return ensureView(slot);
    }
    return views.get(makeViewKey('telegram', String(slot))) || null;
  }

  function getWebContents({createIfMissing = true, accountId, accountNumber} = {}) {
    const requested = accountNumber !== undefined && accountNumber !== null && accountNumber !== ''
      ? accountNumber
      : accountId;
    const slot = resolveAccountSlot(requested);

    if(hasIsolatedTelegramView) {
      return getUsableWebContents(getView(slot, {createIfMissing}));
    }
    if(!isWindowUsable(mainWindow)) {
      throw new Error('Main window is not available');
    }
    return mainWindow.webContents;
  }

  function buildSummary(activeMode, getEffectiveBounds) {
    const activeKey = makeViewKey('telegram', String(activeAccountNumber));
    const wc = hasIsolatedTelegramView
      ? getUsableWebContents(views.get(activeKey))
      : (isWindowUsable(mainWindow) ? mainWindow.webContents : null);
    const activeMeta = ensureMeta(activeAccountNumber);
    const nav = getNavigationFlags(wc);
    const mounted = hasIsolatedTelegramView ? mountedKeys.has(activeKey) : true;

    let totalUnread = 0;
    if(hasIsolatedTelegramView) {
      for(const meta of metas.values()) {
        totalUnread += Math.max(0, Number(meta.unreadCount) || 0);
      }
    } else {
      totalUnread = Math.max(0, Number(activeMeta.unreadCount) || 0);
    }

    return {
      target:              'telegram',
      mode:                'telegram',
      activeAccountId:     String(activeAccountNumber),
      activeAccountNumber,
      title:               sanitizeAppTitle(wc?.getTitle?.(), sanitizeAppTitle(activeMeta.title, APP_TITLE)),
      url:                 wc?.getURL?.() || activeMeta.url,
      active:              activeMode === 'telegram',
      mounted,
      created:             hasIsolatedTelegramView ? !!wc : true,
      unreadCount:         totalUnread,
      loading:             typeof wc?.isLoading === 'function' ? !!wc.isLoading() : activeMeta.loading,
      bounds:              mounted ? getEffectiveBounds() : {x: 0, y: 0, width: 0, height: 0},
      canGoBack:           nav.canGoBack,
      canGoForward:        nav.canGoForward
    };
  }

  function syncLayout(contentView, {shouldMount, effectiveBounds}) {
    if(!hasIsolatedTelegramView) {
      return false;
    }

    const activeKey = makeViewKey('telegram', String(activeAccountNumber));
    for(const [viewKey, view] of views.entries()) {
      if(!getUsableWebContents(view)) {
        mountedKeys.delete(viewKey);
        continue;
      }
      if(!shouldMount || viewKey !== activeKey) {
        if(mountedKeys.has(viewKey)) {
          contentView?.removeChildView?.(view);
          mountedKeys.delete(viewKey);
        }
        view.setVisible?.(false);
        if(viewKey !== activeKey) {
          getUsableWebContents(view)?.setBackgroundThrottling?.(true);
        }
      }
    }

    let workspaceJustMounted = false;
    if(shouldMount) {
      const activeView = ensureView(activeAccountNumber);
      const activeWc = getUsableWebContents(activeView);
      if(activeWc) {
        activeWc.setBackgroundThrottling?.(false);
        if(!mountedKeys.has(activeKey)) {
          contentView?.addChildView?.(activeView);
          mountedKeys.add(activeKey);
          workspaceJustMounted = true;
        }
        activeView.setVisible?.(true);
        activeView.setBounds?.(effectiveBounds);
      }
    }

    return workspaceJustMounted;
  }

  function broadcastState(state) {
    if(!hasIsolatedTelegramView) {
      return;
    }
    for(const view of views.values()) {
      getUsableWebContents(view)?.send?.(MULTIMODAL_CHANNELS.stateChanged, state);
    }
  }

  function disposeAccountView(accountNumberOrId) {
    const slot = normalizeTelegramAccountNumber(accountNumberOrId);
    const viewKey = makeViewKey('telegram', String(slot));
    const pipSupport = pipSupports.get(viewKey);
    if(pipSupport) {
      pipSupport.closeAll();
      pipSupports.delete(viewKey);
    }

    const view = views.get(viewKey);
    const contentView = isWindowUsable(mainWindow) ? mainWindow.contentView : null;
    if(view) {
      disposeView(view, mountedKeys.has(viewKey), contentView);
      mountedKeys.delete(viewKey);
      views.delete(viewKey);
    }
    metas.delete(slot);

    if(activeAccountNumber === slot) {
      activeAccountNumber = DEFAULT_TELEGRAM_ACCOUNT_NUMBER;
    }

    return {
      disposed:            Boolean(view),
      accountNumber:       slot,
      activeAccountNumber
    };
  }

  function disposeAll(contentView) {
    for(const pipSupport of pipSupports.values()) {
      pipSupport.closeAll();
    }
    pipSupports.clear();

    for(const [viewKey, view] of views.entries()) {
      disposeView(view, mountedKeys.has(viewKey), contentView);
      mountedKeys.delete(viewKey);
    }
    views.clear();
    metas.clear();
  }

  return {
    broadcastState,
    buildSummary,
    disposeAccountView,
    disposeAll,
    ensureMeta,
    ensureView,
    getActiveAccountNumber: () => activeAccountNumber,
    getView,
    getWebContents,
    hasIsolatedTelegramView,
    setActiveAccountNumber: (accountNumberOrId) => {
      activeAccountNumber = normalizeTelegramAccountNumber(accountNumberOrId);
      return activeAccountNumber;
    },
    syncLayout,
    warmAccounts
  };
}

module.exports = {
  createTelegramViewsManager
};
