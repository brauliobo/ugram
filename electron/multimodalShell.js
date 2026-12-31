const path = require('node:path');
const {bindServiceNavigation, createOfflineReloadManager} = require('./serviceNavigation');
const {syncExternalViewThrottling} = require('./multimodalThrottling');
const {
  APP_TITLE,
  formatWindowTitle,
  parseTelegramNotificationCount,
  sanitizeAppTitle
} = require('./pipWindow');
const {
  clampBounds,
  createBaseWebPreferences,
  DEFAULT_ACCOUNT_ID,
  DEFAULT_ACCOUNT_LABEL,
  DEFAULT_DRAWER_WIDTH,
  DEFAULT_SHELL_BAR_HEIGHT,
  EXTERNAL_SERVICE_CONFIG,
  getServicePartition,
  getUsableWebContents,
  isAllowedServiceUrl,
  isExternalMode,
  isShellTarget,
  isValidMode,
  isWindowUsable,
  makeViewKey,
  MULTIMODAL_CHANNELS,
  MULTIMODAL_MODES,
  normalizeTargetMode,
  SERVICE_INTERNAL_CHANNELS,
  SHELL_TARGET
} = require('./multimodalConstants');
const {
  ALLOWED_SERVICE_PERMISSIONS,
  computeCleanUserAgent,
  configureDefaultSession,
  configureServiceSession,
  disposeView,
  getNavigationFlags,
  MAX_CONSOLE_ENTRIES,
  normalizeConsoleEntry,
  SERVICE_NOTIFICATION_HOOK_SCRIPT
} = require('./multimodal/sessionPermissions');
const {
  loadAccountsStore,
  saveAccountsStoreToDisk
} = require('./multimodal/accountsStore');
const {createShortcutHandlers} = require('./multimodal/shortcuts');
const {buildContextMenuTemplate} = require('./multimodal/contextMenu');
const {createCrossLinkRouter} = require('./multimodal/crossLink');
const {createAccountPopoverController} = require('./multimodal/accountPopover');
const {createAccountManager} = require('./multimodal/accountManager');
const {createNavigationActions} = require('./multimodal/navigationActions');
const {createTelegramViewsManager} = require('./multimodal/telegramViews');
const {refreshMultimodalConfig, registerMultimodalIpc} = require('./multimodal/ipcBindings');

function createMultimodalShell({
  mainWindow,
  WebContentsView,
  session,
  Menu,
  ipcMain,
  desktopCapturer,
  dialog,
  openExternal,
  isDev = false,
  iconPath = null,
  telegramUrl = null,
  shellUrl = null,
  telegramPreloadPath = path.join(__dirname, 'preload.js'),
  isAllowedTelegramNavigation = null,
  servicePreloadPath = path.join(__dirname, 'servicePreload.js'),
  accountsStorePath = null,
  autoWarmExternalAccounts = true,
  externalWarmDelayMs = 1500,
  onShareFromView,
  onStateChange = null
}) {
  const hasIsolatedTelegramView = typeof telegramUrl === 'string' && telegramUrl.trim().length > 0;
  const cleanUserAgent = computeCleanUserAgent(session?.defaultSession?.getUserAgent?.() || '');
  const views = new Map();
  const mountedViews = new Set();
  const configuredPartitions = new Set();
  const pendingDeliveries = new Map();
  const offlineReloads = createOfflineReloadManager();
  const accountStore = loadAccountsStore(accountsStorePath);
  const consoleBuffers = MULTIMODAL_MODES.reduce((acc, mode) => {
    acc[mode] = [];
    return acc;
  }, {[SHELL_TARGET]: []});
  const accountMeta = new Map();

  let activeMode = 'telegram';
  let overlayVisible = false;
  let drawerRightInset = 0;
  let drawerTopInset = 0;
  let bounds = null;
  let destroyed = false;
  let shareHandler = onShareFromView || null;

  function ensureAccountMeta(mode, accountId = DEFAULT_ACCOUNT_ID) {
    const key = makeViewKey(mode, accountId);
    if(!accountMeta.has(key)) {
      const config = EXTERNAL_SERVICE_CONFIG[mode];
      accountMeta.set(key, {
        mode,
        accountId,
        title:       config ? config.title : mode,
        url:         config ? config.url : '',
        unreadCount: 0,
        loading:     false
      });
    }
    return accountMeta.get(key);
  }

  for(const mode of Object.keys(EXTERNAL_SERVICE_CONFIG)) {
    for(const acc of accountStore.accounts[mode]) {
      ensureAccountMeta(mode, acc.id);
    }
  }

  const saveAccountsStore = () => saveAccountsStoreToDisk(accountsStorePath, accountStore);

  function ensureModeAccountStore(mode) {
    if(!accountStore.accounts[mode]) {
      accountStore.accounts[mode] = [{id: DEFAULT_ACCOUNT_ID, label: DEFAULT_ACCOUNT_LABEL}];
    }
    if(!accountStore.activeAccounts[mode] || !accountStore.accounts[mode].some((acc) => acc.id === accountStore.activeAccounts[mode])) {
      accountStore.activeAccounts[mode] = DEFAULT_ACCOUNT_ID;
    }
    ensureAccountMeta(mode, DEFAULT_ACCOUNT_ID);
  }

  function getActiveAccountId(mode) {
    ensureModeAccountStore(mode);
    return accountStore.activeAccounts[mode] || DEFAULT_ACCOUNT_ID;
  }

  function resolveAccountId(mode, accountId) {
    ensureModeAccountStore(mode);
    if(accountId === undefined || accountId === null || accountId === '') {
      return getActiveAccountId(mode);
    }
    const normalized = String(accountId).trim();
    if(!accountStore.accounts[mode].some((acc) => acc.id === normalized)) {
      throw new Error(`Account not found for ${mode}: ${normalized}`);
    }
    return normalized;
  }

  function setShareHandler(handler) {
    shareHandler = handler;
  }

  function attachConsoleCapture(target, webContents) {
    if(!webContents || typeof webContents.on !== 'function') {
      return;
    }

    const buffer = consoleBuffers[target];
    webContents.on('console-message', (event, level, message, line, sourceId) => {
      buffer.push(normalizeConsoleEntry(event, level, message, line, sourceId));
      if(buffer.length > MAX_CONSOLE_ENTRIES) {
        buffer.splice(0, buffer.length - MAX_CONSOLE_ENTRIES);
      }
    });
  }

  function getEffectiveBounds() {
    let base;
    if(bounds) {
      base = bounds;
    } else {
      const contentBounds = mainWindow?.getContentBounds?.();
      if(contentBounds) {
        const topInset = hasIsolatedTelegramView ? DEFAULT_SHELL_BAR_HEIGHT : 0;
        base = clampBounds({
          x:      0,
          y:      topInset,
          width:  contentBounds.width,
          height: Math.max(0, contentBounds.height - topInset)
        });
      } else {
        base = {x: 0, y: 0, width: 0, height: 0};
      }
    }

    if(drawerRightInset <= 0 && drawerTopInset <= 0) {
      return base;
    }

    const minWidth = Math.min(base.width, 320);
    const width = drawerRightInset > 0
      ? Math.max(minWidth, base.width - drawerRightInset)
      : base.width;
    const y = base.y + drawerTopInset;
    const height = Math.max(0, base.height - drawerTopInset);

    return clampBounds({x: base.x, y, width, height});
  }

  function buildViewSummary(mode) {
    if(isShellTarget(mode)) {
      const wc = isWindowUsable(mainWindow) ? mainWindow.webContents : null;
      const nav = getNavigationFlags(wc);

      return {
        target:       SHELL_TARGET,
        mode:         SHELL_TARGET,
        title:        sanitizeAppTitle(wc?.getTitle?.(), APP_TITLE),
        url:          wc?.getURL?.() || '',
        active:       true,
        mounted:      true,
        created:      !!wc,
        unreadCount:  0,
        loading:      typeof wc?.isLoading === 'function' ? !!wc.isLoading() : false,
        bounds:       mainWindow?.getContentBounds?.() || {x: 0, y: 0, width: 0, height: 0},
        canGoBack:    nav.canGoBack,
        canGoForward: nav.canGoForward
      };
    }

    if(mode === 'telegram') {
      return telegramViews.buildSummary(activeMode, getEffectiveBounds);
    }

    ensureModeAccountStore(mode);
    const activeAccountId = getActiveAccountId(mode);
    const activeKey = makeViewKey(mode, activeAccountId);
    const activeWc = getUsableWebContents(views.get(activeKey));
    const activeMeta = ensureAccountMeta(mode, activeAccountId);
    const nav = getNavigationFlags(activeWc);
    const mounted = mountedViews.has(activeKey);

    const accounts = accountStore.accounts[mode].map((acc) => {
      const key = makeViewKey(mode, acc.id);
      const wc = getUsableWebContents(views.get(key));
      const meta = ensureAccountMeta(mode, acc.id);

      return {
        id:          acc.id,
        label:       acc.label,
        partition:   getServicePartition(mode, acc.id),
        unreadCount: meta.unreadCount,
        created:     !!wc,
        active:      acc.id === activeAccountId,
        title:       wc?.getTitle?.() || meta.title,
        url:         wc?.getURL?.() || meta.url
      };
    });

    const totalUnread = accounts.reduce((sum, acc) => sum + (Number(acc.unreadCount) || 0), 0);

    return {
      target:       mode,
      mode,
      activeAccountId,
      accounts,
      title:        activeWc?.getTitle?.() || activeMeta.title,
      url:          activeWc?.getURL?.() || activeMeta.url,
      active:       activeMode === mode,
      mounted,
      created:      !!activeWc,
      unreadCount:  totalUnread,
      loading:      typeof activeWc?.isLoading === 'function' ? !!activeWc.isLoading() : activeMeta.loading,
      bounds:       mounted ? getEffectiveBounds() : {x: 0, y: 0, width: 0, height: 0},
      canGoBack:    nav.canGoBack,
      canGoForward: nav.canGoForward
    };
  }

  function getState() {
    const viewSummaries = {};
    for(const mode of MULTIMODAL_MODES) {
      viewSummaries[mode] = buildViewSummary(mode);
    }

    return {
      activeMode,
      overlayVisible,
      accountPopoverOpen: accountPopover.isOpen(),
      drawerRightInset,
      drawerTopInset,
      isolatedShell:      hasIsolatedTelegramView,
      windowFocused:      typeof mainWindow?.isFocused === 'function' ? Boolean(mainWindow.isFocused()) : true,
      windowVisible:      typeof mainWindow?.isVisible === 'function' ? Boolean(mainWindow.isVisible()) : true,
      bounds:             getEffectiveBounds(),
      views:              viewSummaries
    };
  }

  function listViews() {
    return MULTIMODAL_MODES.map((mode) => buildViewSummary(mode));
  }

  function syncMainWindowTitle(state) {
    if(!isWindowUsable(mainWindow) || typeof mainWindow.setTitle !== 'function') {
      return;
    }

    let totalUnread = 0;
    const viewsState = state?.views;
    if(viewsState && typeof viewsState === 'object') {
      for(const mode of MULTIMODAL_MODES) {
        totalUnread += Math.max(0, Number(viewsState[mode]?.unreadCount) || 0);
      }
    }

    mainWindow.setTitle(formatWindowTitle({totalUnread}));
  }

  function emitStateChange() {
    if(destroyed || !isWindowUsable(mainWindow)) {
      return;
    }

    const state = getState();
    syncMainWindowTitle(state);
    mainWindow.webContents?.send?.(MULTIMODAL_CHANNELS.stateChanged, state);
    telegramViews.broadcastState(state);
    getUsableWebContents(accountPopover.getView())?.send?.(MULTIMODAL_CHANNELS.stateChanged, state);
    if(typeof onStateChange === 'function') {
      try {
        onStateChange(state);
      } catch(error) {
        console.warn('Failed to run multimodal onStateChange callback:', error);
      }
    }
  }

  const accountPopover = createAccountPopoverController({
    mainWindow,
    WebContentsView,
    session,
    isDev,
    shellUrl,
    telegramPreloadPath,
    isDestroyed:    () => destroyed,
    getState,
    syncViewLayout: () => syncViewLayout(),
    emitStateChange
  });

  const syncThrottling = (opts) => syncExternalViewThrottling({destroyed, mainWindow, activeMode, overlayVisible, getActiveAccountId, views, ...opts});

  function syncViewLayout() {
    if(destroyed || !isWindowUsable(mainWindow)) {
      return;
    }

    const contentView = mainWindow.contentView;
    const effectiveBounds = getEffectiveBounds();
    const shouldMountTelegram = hasIsolatedTelegramView && activeMode === 'telegram' && !overlayVisible;
    const activeKey = isExternalMode(activeMode)
      ? makeViewKey(activeMode, getActiveAccountId(activeMode))
      : null;

    for(const [viewKey, view] of views.entries()) {
      if(!getUsableWebContents(view)) {
        mountedViews.delete(viewKey);
        continue;
      }

      const shouldMount = viewKey === activeKey && !overlayVisible;
      if(!shouldMount) {
        if(mountedViews.has(viewKey)) {
          contentView?.removeChildView?.(view);
          mountedViews.delete(viewKey);
        }
        view.setVisible?.(false);
      }
    }

    let workspaceJustMounted = telegramViews.syncLayout(contentView, {
      shouldMount: shouldMountTelegram,
      effectiveBounds
    });
    if(!shouldMountTelegram && activeKey && !overlayVisible) {
      const activeView = views.get(activeKey);
      if(getUsableWebContents(activeView)) {
        if(!mountedViews.has(activeKey)) {
          contentView?.addChildView?.(activeView);
          mountedViews.add(activeKey);
          workspaceJustMounted = true;
        }
        activeView.setVisible?.(true);
        activeView.setBounds?.(effectiveBounds);
      }
    }

    accountPopover.syncLayout(contentView, {overlayVisible, workspaceJustMounted});
    syncThrottling();
  }

  function attachMetaListeners(wc, meta, {isTelegram = false} = {}) {
    const applyTitle = (rawTitle) => {
      if(isTelegram) {
        meta.title = sanitizeAppTitle(rawTitle, APP_TITLE);
        meta.unreadCount = parseTelegramNotificationCount(rawTitle);
      } else {
        meta.title = rawTitle || meta.title;
      }
    };

    wc.on?.('did-start-loading', () => {
      meta.loading = true;
      emitStateChange();
    });

    wc.on?.('did-stop-loading', () => {
      meta.loading = false;
      meta.url = wc.getURL?.() || meta.url;
      applyTitle(wc.getTitle?.());
      emitStateChange();
    });

    wc.on?.('did-navigate', (_event, url) => {
      meta.url = url;
      emitStateChange();
    });

    wc.on?.('did-navigate-in-page', (_event, url) => {
      meta.url = url;
      emitStateChange();
    });

    wc.on?.('page-title-updated', (_event, title) => {
      applyTitle(title);
      emitStateChange();
    });
  }

  const navigationActions = createNavigationActions({
    getActiveMode:    () => activeMode,
    getWebContents:   (target, opts) => getWebContents(target, opts),
    ensureView:       (mode, accountId) => ensureView(mode, accountId),
    buildViewSummary,
    emitStateChange,
    openExternal,
    pendingDeliveries,
    consoleBuffers
  });
  const {
    deliverShareToView,
    getConsoleLogs,
    goBack,
    goForward,
    injectScript,
    navigate,
    openDevTools,
    openExternalView,
    reload
  } = navigationActions;

  const shortcutHandlers = createShortcutHandlers({
    getActiveMode:  () => activeMode,
    getWebContents: (target, opts) => getWebContents(target, opts),
    switchMode:     (mode) => switchMode(mode),
    goBack,
    goForward,
    navigate,
    reload
  });

  const {isServiceLoggedIn, routeCrossLink} = createCrossLinkRouter({
    views,
    session,
    accountsStorePath,
    resolveAccountId,
    focusWorkspace: (mode, accountId) => focusWorkspace(mode, accountId),
    getWebContents: (target, opts) => getWebContents(target, opts)
  });

  const telegramViews = createTelegramViewsManager({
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
  });

  function ensureTelegramView(accountNumber, options) {
    return telegramViews.ensureView(accountNumber, options);
  }

  async function switchTelegramAccount(accountNumber, options = {}) {
    const slot = telegramViews.setActiveAccountNumber(accountNumber);
    if(hasIsolatedTelegramView) {
      telegramViews.ensureView(slot, options);
    }

    if(options?.switchMode !== false) {
      activeMode = 'telegram';
    }
    if(accountPopover.isOpen()) {
      accountPopover.setOpenRaw(false);
    }

    syncViewLayout();

    if(options?.focus !== false && activeMode === 'telegram' && !overlayVisible) {
      telegramViews.getWebContents({createIfMissing: false, accountNumber: slot})?.focus?.();
    }

    emitStateChange();

    return {
      ...getState(),
      activeAccountId:     String(slot),
      activeAccountNumber: slot
    };
  }

  function disposeTelegramAccountView(accountNumber) {
    const result = telegramViews.disposeAccountView(accountNumber);
    syncViewLayout();
    emitStateChange();
    return result;
  }

  async function warmTelegramAccounts(accountNumbers) {
    if(destroyed) {
      return {
        ...getState(),
        warmedAccounts: []
      };
    }

    const result = telegramViews.warmAccounts(accountNumbers);
    emitStateChange();
    return {
      ...getState(),
      warmedAccounts: result.warmedAccounts
    };
  }

  async function warmAllExternalAccounts() {
    if(destroyed) {
      return {warmed: []};
    }

    const warmed = [];
    for(const mode of Object.keys(EXTERNAL_SERVICE_CONFIG)) {
      ensureModeAccountStore(mode);
      const accounts = [...(accountStore.accounts[mode] || [])];
      for(const acc of accounts) {
        if(destroyed) {
          return {warmed};
        }
        try {
          const loggedIn = await isServiceLoggedIn(mode, acc.id);
          if(destroyed) {
            return {warmed};
          }
          if(loggedIn) {
            const viewKey = makeViewKey(mode, acc.id);
            const alreadyCreated = Boolean(getUsableWebContents(views.get(viewKey)));
            ensureView(mode, acc.id);
            if(!alreadyCreated) {
              warmed.push({mode, accountId: acc.id});
            }
          }
        } catch(error) {
          console.warn(`Failed to pre-warm ${mode} (${acc.id}) view:`, error);
        }
      }
    }

    if(warmed.length && !destroyed) {
      emitStateChange();
    }
    return {warmed};
  }

  function ensureView(mode, accountId) {
    if(!isExternalMode(mode)) {
      throw new Error(`Unsupported external view mode: ${mode}`);
    }

    const resolvedAccountId = resolveAccountId(mode, accountId);
    const viewKey = makeViewKey(mode, resolvedAccountId);

    const existing = views.get(viewKey);
    if(getUsableWebContents(existing)) {
      return existing;
    }

    const config = EXTERNAL_SERVICE_CONFIG[mode];
    const partition = getServicePartition(mode, resolvedAccountId);
    const ses = session?.fromPartition?.(partition);

    if(ses && !configuredPartitions.has(partition)) {
      configureServiceSession(ses, cleanUserAgent, {mode, desktopCapturer});
      configuredPartitions.add(partition);
    }

    const view = new WebContentsView({
      webPreferences: createBaseWebPreferences(isDev, {
        partition,
        preload: servicePreloadPath
      })
    });

    const wc = view.webContents;
    if(cleanUserAgent && typeof wc.setUserAgent === 'function') {
      wc.setUserAgent(cleanUserAgent);
    }
    if(typeof wc.setAudioMuted === 'function') {
      wc.setAudioMuted(false);
    }

    attachConsoleCapture(mode, wc);
    shortcutHandlers.bindWorkspaceShortcutInput(wc, mode);
    wc.on?.('focus', () => {
      if(accountPopover.isOpen()) {
        accountPopover.close();
      }
    });

    bindServiceNavigation({wc, mode, mainWindow, dialog, openExternal, routeCrossLink, viewKey, offlineReloads});

    wc.on?.('context-menu', (_event, params) => {
      if(!Menu || typeof Menu.buildFromTemplate !== 'function') {
        return;
      }

      const menu = Menu.buildFromTemplate(buildContextMenuTemplate({
        mode,
        webContents:     wc,
        params,
        accountId:       resolvedAccountId,
        isDev,
        openExternal,
        getShareHandler: () => shareHandler
      }));
      menu.popup?.({window: mainWindow});
    });

    wc.on?.('dom-ready', () => {
      wc.executeJavaScript?.(SERVICE_NOTIFICATION_HOOK_SCRIPT, true)?.catch?.(() => {});
      syncThrottling({force: true, targetWc: wc});
    });
    wc.on?.('did-finish-load', () => syncThrottling({force: true, targetWc: wc}));

    attachMetaListeners(wc, ensureAccountMeta(mode, resolvedAccountId));

    views.set(viewKey, view);
    view.setVisible?.(false);
    syncThrottling();

    if(typeof wc.loadURL === 'function') {
      Promise.resolve(wc.loadURL(config.url, cleanUserAgent ? {userAgent: cleanUserAgent} : undefined)).catch((error) => {
        console.warn(`Failed to load ${mode} (${resolvedAccountId}) view (${config.url}):`, error);
      });
    }

    return view;
  }

  function findViewBySender(sender) {
    if(!sender) {
      return null;
    }

    for(const [viewKey, view] of views.entries()) {
      if(view.webContents === sender) {
        const sepIdx = viewKey.indexOf(':');
        const mode = sepIdx === -1 ? viewKey : viewKey.slice(0, sepIdx);
        const accountId = sepIdx === -1 ? DEFAULT_ACCOUNT_ID : viewKey.slice(sepIdx + 1);
        return {mode, accountId, viewKey};
      }
    }

    return null;
  }

  function getWebContents(target = 'telegram', {createIfMissing = true, accountId, accountNumber} = {}) {
    const normalizedTarget = normalizeTargetMode(target);
    if(isShellTarget(normalizedTarget)) {
      if(!isWindowUsable(mainWindow)) {
        throw new Error('Main window is not available');
      }
      return mainWindow.webContents;
    }

    if(normalizedTarget === 'telegram') {
      return telegramViews.getWebContents({createIfMissing, accountId, accountNumber});
    }

    if(!isExternalMode(normalizedTarget)) {
      throw new Error(`Unsupported target view: ${target}`);
    }

    const resolvedAccountId = resolveAccountId(normalizedTarget, accountId);
    const viewKey = makeViewKey(normalizedTarget, resolvedAccountId);
    const view = createIfMissing ? ensureView(normalizedTarget, resolvedAccountId) : views.get(viewKey);
    return getUsableWebContents(view);
  }

  const {addAccount, listAccounts, removeAccount, renameAccount, switchAccount} = createAccountManager({
    mainWindow,
    accountStore,
    accountMeta,
    views,
    mountedViews,
    ensureModeAccountStore,
    ensureAccountMeta,
    resolveAccountId,
    ensureView,
    buildViewSummary,
    getState,
    getActiveMode: () => activeMode,
    setActiveMode: (mode) => {
      activeMode = mode;
    },
    syncViewLayout,
    saveAccountsStore,
    emitStateChange,
    switchTelegramAccount
  });

  async function switchMode(mode) {
    if(!isValidMode(mode)) {
      throw new Error(`Unsupported mode: ${mode}`);
    }

    if(mode === 'telegram' && hasIsolatedTelegramView) {
      ensureTelegramView();
    } else if(isExternalMode(mode)) {
      ensureView(mode);
    }

    activeMode = mode;
    if(accountPopover.isOpen()) {
      accountPopover.setOpenRaw(false);
    }
    syncViewLayout();
    emitStateChange();

    return getState();
  }

  async function focusWorkspace(mode = activeMode, accountId = undefined) {
    const normalizedMode = normalizeTargetMode(mode || activeMode);
    if(!isValidMode(normalizedMode)) {
      throw new Error(`Unsupported mode: ${mode}`);
    }

    if(isWindowUsable(mainWindow)) {
      if(mainWindow.isMinimized?.()) mainWindow.restore?.();
      if(!mainWindow.isVisible?.()) mainWindow.show?.();
      mainWindow.focus?.();
    }

    if(overlayVisible) overlayVisible = false;
    if(accountPopover.isOpen()) accountPopover.setOpenRaw(false);

    const hasExplicitAccount = accountId !== undefined && accountId !== null && accountId !== '';
    const state = hasExplicitAccount && (normalizedMode === 'telegram' || isExternalMode(normalizedMode))
      ? await switchAccount(normalizedMode, accountId, {switchMode: true})
      : await switchMode(normalizedMode);

    getWebContents(normalizedMode, {createIfMissing: false, accountId})?.focus?.();
    return state;
  }

  function setBounds(rect) {
    const next = clampBounds(rect);
    if(next.width < 100 || next.height < 100) {
      return getEffectiveBounds();
    }
    bounds = next;
    syncViewLayout();
    return bounds;
  }

  function setOverlayVisible(input) {
    let nextOverlay = overlayVisible;
    let nextRightInset = drawerRightInset;
    let nextTopInset = drawerTopInset;

    if(input && typeof input === 'object') {
      if(input.hideView !== undefined) nextOverlay = !!input.hideView;
      else if(input.open !== undefined) nextOverlay = !!input.open;

      if(input.rightInset !== undefined) {
        nextRightInset = Math.max(0, Math.round(Number(input.rightInset) || 0));
      } else if(input.drawerOpen !== undefined) {
        nextRightInset = input.drawerOpen ? DEFAULT_DRAWER_WIDTH : 0;
      }

      if(input.topInset !== undefined) {
        nextTopInset = Math.max(0, Math.round(Number(input.topInset) || 0));
      }
    } else {
      nextOverlay = !!input;
    }

    if(nextOverlay !== overlayVisible || nextRightInset !== drawerRightInset || nextTopInset !== drawerTopInset) {
      overlayVisible = nextOverlay;
      drawerRightInset = nextRightInset;
      drawerTopInset = nextTopInset;
      syncViewLayout();
      emitStateChange();
    }
    return getState();
  }

  function setDrawerInset(rightInset) {
    const next = Math.max(0, Math.round(Number(rightInset) || 0));
    if(drawerRightInset !== next) {
      drawerRightInset = next;
      syncViewLayout();
      emitStateChange();
    }
    return getState();
  }

  const refreshConfig = (overrideConstants) => refreshMultimodalConfig({
    overrideConstants,
    isDestroyed: () => destroyed,
    consoleBuffers,
    views,
    ensureModeAccountStore,
    ensureAccountMeta,
    emitStateChange
  });

  const onAppCommand = (_event, cmd) => {
    if(cmd === 'browser-backward') shortcutHandlers.triggerNavigationBack(activeMode);
    else if(cmd === 'browser-forward') shortcutHandlers.triggerNavigationForward(activeMode);
  };
  const windowStateHandlers = ['blur', 'focus', 'hide', 'show', 'minimize', 'restore'].map((eventName) => {
    const handler = () => {
      if(eventName === 'blur' && accountPopover.isOpen()) accountPopover.close();
      if(eventName === 'hide' || eventName === 'show' || eventName === 'minimize' || eventName === 'restore') syncThrottling();
      emitStateChange();
    };
    mainWindow?.on?.(eventName, handler);
    return [eventName, handler];
  });
  mainWindow?.on?.('app-command', onAppCommand);

  if(hasIsolatedTelegramView) {
    if(mainWindow?.webContents) {
      attachConsoleCapture(SHELL_TARGET, mainWindow.webContents);
      shortcutHandlers.bindWorkspaceShortcutInput(mainWindow.webContents, null);
    }
    ensureTelegramView();
    syncViewLayout();
  } else if(mainWindow?.webContents) {
    attachConsoleCapture('telegram', mainWindow.webContents);
    shortcutHandlers.bindWorkspaceShortcutInput(mainWindow.webContents, 'telegram');
  }

  const unregisterIpc = registerMultimodalIpc({
    ipcMain,
    getActiveMode:     () => activeMode,
    getState,
    switchMode,
    focusWorkspace,
    setBounds,
    setOverlayVisible,
    setDrawerInset,
    setAccountPopover: accountPopover.setAccountPopover,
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
    getShareHandler:   () => shareHandler,
    pendingDeliveries
  });

  let externalWarmTimer = null;
  if(autoWarmExternalAccounts && externalWarmDelayMs >= 0) {
    externalWarmTimer = setTimeout(() => {
      externalWarmTimer = null;
      void warmAllExternalAccounts();
    }, externalWarmDelayMs);
    externalWarmTimer.unref?.();
  }

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;

    if(externalWarmTimer) {
      clearTimeout(externalWarmTimer);
      externalWarmTimer = null;
    }

    mainWindow?.removeListener?.('app-command', onAppCommand);
    for(const [eventName, handler] of windowStateHandlers) {
      mainWindow?.removeListener?.(eventName, handler);
    }

    for(const resolve of pendingDeliveries.values()) {
      resolve({delivered: false, method: 'aborted', reason: 'Multimodal shell destroyed'});
    }
    pendingDeliveries.clear();

    offlineReloads.dispose();
    unregisterIpc();

    const contentView = isWindowUsable(mainWindow) ? mainWindow.contentView : null;
    accountPopover.dispose(contentView);
    telegramViews.disposeAll(contentView);

    for(const [viewKey, view] of views.entries()) {
      disposeView(view, mountedViews.has(viewKey), contentView);
      mountedViews.delete(viewKey);
    }

    views.clear();
  }

  return {
    addAccount,
    cleanUserAgent,
    deliverShareToView,
    destroy,
    disposeTelegramAccountView,
    ensureTelegramView,
    ensureView,
    focusWorkspace,
    getConsoleLogs,
    getOfflineDeferredViews: offlineReloads.listOfflineDeferred,
    getState,
    getWebContents,
    goBack,
    goForward,
    injectScript,
    listAccounts,
    listViews,
    navigate,
    notifyNetworkOnline:     offlineReloads.handleNetworkOnline,
    openDevTools,
    openExternalView,
    routeCrossLink,
    isServiceLoggedIn,
    refreshConfig,
    reload,
    removeAccount,
    renameAccount,
    setAccountPopover: accountPopover.setAccountPopover,
    setBounds,
    setDrawerInset,
    setOverlayOpen:    setOverlayVisible,
    setOverlayVisible,
    setShareHandler,
    switchAccount,
    switchMode,
    switchTelegramAccount,
    warmAllExternalAccounts,
    warmTelegramAccounts
  };
}

module.exports = {
  ALLOWED_SERVICE_PERMISSIONS,
  clampBounds,
  computeCleanUserAgent,
  configureDefaultSession,
  configureServiceSession,
  createMultimodalShell,
  DEFAULT_ACCOUNT_ID,
  DEFAULT_ACCOUNT_LABEL,
  EXTERNAL_SERVICE_CONFIG,
  getServicePartition,
  isAllowedServiceUrl,
  isExternalMode,
  isValidMode,
  makeViewKey,
  MAX_CONSOLE_ENTRIES,
  MULTIMODAL_CHANNELS,
  MULTIMODAL_MODES,
  SERVICE_INTERNAL_CHANNELS,
  SERVICE_NOTIFICATION_HOOK_SCRIPT
};
