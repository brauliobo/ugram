const fs = require('node:fs');
const {bindServiceNavigation, resolveCrossWorkspaceLink} = require('./serviceNavigation');
const {
  APP_TITLE,
  attachPipWindowSupport,
  formatWindowTitle,
  parseTelegramNotificationCount,
  sanitizeAppTitle
} = require('./pipWindow');
const path = require('node:path');
const {
  ACCOUNT_POPOVER_MAX_HEIGHT,
  ACCOUNT_POPOVER_MIN_HEIGHT,
  ACCOUNT_POPOVER_WIDTH,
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
  isValidControlTarget,
  isValidMode,
  isWebContentsUsable,
  isWindowUsable,
  makeViewKey,
  MAX_ACCOUNT_LABEL_LENGTH,
  MULTIMODAL_CHANNELS,
  MULTIMODAL_MODES,
  normalizeTargetMode,
  parseHttpUrl,
  SERVICE_INTERNAL_CHANNELS,
  SHARE_TARGETS,
  SHELL_TARGET,
  VALID_SHARE_TARGETS
} = require('./multimodalConstants');

const MAX_CONSOLE_ENTRIES = 200;

const ALLOWED_SERVICE_PERMISSIONS = new Set([
  'media',
  'mediaKeySystem',
  'audioCapture',
  'videoCapture',
  'display-capture',
  'speaker-selection',
  'notifications',
  'clipboard-read',
  'clipboard-sanitized-write',
  'clipboard-write',
  'fullscreen',
  'pointerLock',
  'hid'
]);

const CONSOLE_LEVELS = ['verbose', 'info', 'warning', 'error'];

const SERVICE_NOTIFICATION_HOOK_SCRIPT = `(() => {
  if(window.__ugramNotifHooked || typeof window.Notification !== 'function') {
    return;
  }
  window.__ugramNotifHooked = true;
  const NativeNotification = window.Notification;
  const notifyClick = () => {
    try {
      window.postMessage({__ugramServiceNotificationClick: true}, '*');
    } catch(error) {}
  };
  const WrappedNotification = new Proxy(NativeNotification, {
    construct(target, args) {
      const instance = Reflect.construct(target, args);
      try {
        instance.addEventListener('click', notifyClick);
      } catch(error) {}
      return instance;
    },
    get(target, prop) {
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
  try {
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      writable:     true,
      value:        WrappedNotification
    });
  } catch(error) {
    window.Notification = WrappedNotification;
  }
})();`;

function computeCleanUserAgent(rawUserAgent) {
  if(typeof rawUserAgent !== 'string' || !rawUserAgent.trim()) {
    return '';
  }

  return rawUserAgent
    .replace(/\s*Electron\/[^\s]+/gi, '')
    .replace(/\s*ugram\/[^\s]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function normalizeConsoleEntry(event, legacyLevel, legacyMessage, legacyLine, legacySourceId) {
  const isEventObject = event && typeof event.message === 'string';
  const rawLevel = isEventObject ? event.level : legacyLevel;
  const level = typeof rawLevel === 'string'
    ? rawLevel
    : (CONSOLE_LEVELS[rawLevel] || String(rawLevel ?? 'info'));

  return {
    ts:       Date.now(),
    level,
    message:  isEventObject ? event.message : String(legacyMessage ?? ''),
    sourceId: isEventObject ? String(event.sourceId || '') : String(legacySourceId ?? ''),
    line:     isEventObject ? Number(event.lineNumber ?? 0) : Number(legacyLine ?? 0)
  };
}

function getNavigationFlags(webContents) {
  if(!isWebContentsUsable(webContents)) {
    return {canGoBack: false, canGoForward: false};
  }

  if(webContents.navigationHistory) {
    return {
      canGoBack:    !!webContents.navigationHistory.canGoBack(),
      canGoForward: !!webContents.navigationHistory.canGoForward()
    };
  }

  return {
    canGoBack:    typeof webContents.canGoBack === 'function' ? !!webContents.canGoBack() : false,
    canGoForward: typeof webContents.canGoForward === 'function' ? !!webContents.canGoForward() : false
  };
}

function isTrustedOriginForMode(mode, originOrUrl) {
  if(!originOrUrl || typeof originOrUrl !== 'string') {
    return true;
  }

  return isAllowedServiceUrl(mode, originOrUrl);
}

function configureSessionPermissions(ses, {isTrustedOrigin, desktopCapturer} = {}) {
  const checkOrigin = (origin) => {
    if(!origin || typeof origin !== 'string') {
      return true;
    }
    if(typeof isTrustedOrigin !== 'function') {
      return true;
    }
    return !!isTrustedOrigin(origin);
  };

  if(typeof ses.setPermissionRequestHandler === 'function') {
    ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
      if(permission === 'notifications') {
        callback(true);
        return;
      }
      const origin = details?.requestingUrl || details?.securityOrigin || webContents?.getURL?.() || '';
      callback(ALLOWED_SERVICE_PERMISSIONS.has(permission) && checkOrigin(origin));
    });
  }

  if(typeof ses.setPermissionCheckHandler === 'function') {
    ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
      if(permission === 'notifications') {
        return true;
      }
      const origin = requestingOrigin || webContents?.getURL?.() || '';
      return ALLOWED_SERVICE_PERMISSIONS.has(permission) && checkOrigin(origin);
    });
  }

  if(typeof ses.setDisplayMediaRequestHandler === 'function') {
    ses.setDisplayMediaRequestHandler(async(request, callback) => {
      try {
        const origin = request?.securityOrigin || request?.frame?.url || '';
        if(!checkOrigin(origin)) {
          callback({});
          return;
        }

        if(!desktopCapturer || typeof desktopCapturer.getSources !== 'function') {
          callback({});
          return;
        }

        const sources = await desktopCapturer.getSources({types: ['screen', 'window']});
        if(!Array.isArray(sources) || !sources.length) {
          callback({});
          return;
        }

        const grant = {video: sources[0]};
        if(request?.audioRequested) {
          grant.audio = 'loopback';
        }
        callback(grant);
      } catch(error) {
        callback({});
      }
    });
  }
}

function configureServiceSession(ses, cleanUserAgent, {mode, desktopCapturer} = {}) {
  if(!ses) {
    return;
  }

  if(cleanUserAgent && typeof ses.setUserAgent === 'function') {
    ses.setUserAgent(cleanUserAgent);
  }

  configureSessionPermissions(ses, {
    isTrustedOrigin: mode ? (origin) => isTrustedOriginForMode(mode, origin) : null,
    desktopCapturer
  });
}

function configureDefaultSession(ses, {isAllowedOrigin, desktopCapturer} = {}) {
  if(!ses) {
    return;
  }

  configureSessionPermissions(ses, {
    isTrustedOrigin: isAllowedOrigin,
    desktopCapturer
  });
}

function validateAccountLabel(label) {
  if(typeof label !== 'string' || !label.trim()) {
    throw new Error('Account label must be a non-empty string');
  }
  const trimmed = label.trim();
  if(trimmed.length > MAX_ACCOUNT_LABEL_LENGTH) {
    throw new Error(`Account label must be at most ${MAX_ACCOUNT_LABEL_LENGTH} characters`);
  }
  return trimmed;
}

function disposeView(view, mounted, contentView) {
  if(!view) {
    return;
  }
  if(mounted) {
    try {
      contentView?.removeChildView?.(view);
    } catch(error) {}
  }
  try {
    const wc = getUsableWebContents(view);
    wc?.close?.({waitForBeforeUnload: false});
  } catch(error) {}
}

function sanitizeAccountLabel(label, fallback = DEFAULT_ACCOUNT_LABEL) {
  if(typeof label !== 'string') {
    return fallback;
  }
  const trimmed = label.trim();
  if(!trimmed) {
    return fallback;
  }
  return trimmed.slice(0, MAX_ACCOUNT_LABEL_LENGTH);
}

function createDefaultAccountStore() {
  const accounts = {};
  const activeAccounts = {};
  for(const mode of Object.keys(EXTERNAL_SERVICE_CONFIG)) {
    accounts[mode] = [{id: DEFAULT_ACCOUNT_ID, label: DEFAULT_ACCOUNT_LABEL}];
    activeAccounts[mode] = DEFAULT_ACCOUNT_ID;
  }
  return {accounts, activeAccounts};
}

function loadAccountsStore(storePath) {
  const store = createDefaultAccountStore();
  if(typeof storePath !== 'string' || !storePath.trim()) {
    return store;
  }

  try {
    if(!fs.existsSync(storePath)) {
      return store;
    }
    const raw = fs.readFileSync(storePath, 'utf8');
    const parsed = JSON.parse(raw);
    if(!parsed || typeof parsed !== 'object') {
      return store;
    }

    for(const mode of Object.keys(EXTERNAL_SERVICE_CONFIG)) {
      const rawList = Array.isArray(parsed.accounts?.[mode]) ? parsed.accounts[mode] : [];
      const seen = new Set();
      const sanitized = [];

      for(const entry of rawList) {
        const id = typeof entry?.id === 'string' ? entry.id.trim() : '';
        if(!id || seen.has(id)) {
          continue;
        }
        seen.add(id);
        sanitized.push({
          id,
          label: sanitizeAccountLabel(entry?.label, id === DEFAULT_ACCOUNT_ID ? DEFAULT_ACCOUNT_LABEL : `Account ${sanitized.length + 1}`)
        });
      }

      if(!seen.has(DEFAULT_ACCOUNT_ID)) {
        sanitized.unshift({id: DEFAULT_ACCOUNT_ID, label: DEFAULT_ACCOUNT_LABEL});
      }

      store.accounts[mode] = sanitized;
      const savedActive = typeof parsed.activeAccounts?.[mode] === 'string' ? parsed.activeAccounts[mode].trim() : '';
      store.activeAccounts[mode] = sanitized.some((acc) => acc.id === savedActive) ? savedActive : DEFAULT_ACCOUNT_ID;
    }
  } catch(error) {
    console.warn(`Failed to load multimodal accounts store (${storePath}):`, error?.message || error);
  }

  return store;
}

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
  onShareFromView,
  onStateChange = null
}) {
  const hasIsolatedTelegramView = typeof telegramUrl === 'string' && telegramUrl.trim().length > 0;
  const cleanUserAgent = computeCleanUserAgent(session?.defaultSession?.getUserAgent?.() || '');
  const views = new Map();
  const mountedViews = new Set();
  const configuredPartitions = new Set();
  const pendingDeliveries = new Map();
  const accountStore = loadAccountsStore(accountsStorePath);
  const consoleBuffers = MULTIMODAL_MODES.reduce((acc, mode) => {
    acc[mode] = [];
    return acc;
  }, {[SHELL_TARGET]: []});
  const telegramMeta = {
    mode:        'telegram',
    title:       APP_TITLE,
    url:         hasIsolatedTelegramView ? telegramUrl : '',
    unreadCount: 0,
    loading:     false
  };
  let telegramView = null;
  let telegramPipSupport = null;
  let telegramMounted = false;
  let accountPopoverView = null;
  let accountPopoverMounted = false;
  let accountPopoverOpen = false;
  const accountPopoverRect = {
    x:      252,
    y:      DEFAULT_SHELL_BAR_HEIGHT,
    width:  ACCOUNT_POPOVER_WIDTH,
    height: 180
  };
  const accountMeta = new Map();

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

  function saveAccountsStore() {
    if(typeof accountsStorePath !== 'string' || !accountsStorePath.trim()) {
      return;
    }

    try {
      fs.mkdirSync(path.dirname(accountsStorePath), {recursive: true});
      const payload = JSON.stringify({
        accounts:       accountStore.accounts,
        activeAccounts: accountStore.activeAccounts
      }, null, 2);
      const tmpPath = `${accountsStorePath}.tmp.${process.pid}.${Date.now()}`;
      fs.writeFileSync(tmpPath, payload, {encoding: 'utf8', mode: 0o600});
      fs.renameSync(tmpPath, accountsStorePath);
    } catch(error) {
      console.warn(`Failed to save multimodal accounts store (${accountsStorePath}):`, error?.message || error);
    }
  }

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

  let activeMode = 'telegram';
  let overlayVisible = false;
  let drawerRightInset = 0;
  let drawerTopInset = 0;
  let bounds = null;
  let destroyed = false;
  let deliveryCounter = 0;
  let shareHandler = onShareFromView || null;

  function setShareHandler(handler) {
    shareHandler = handler;
  }

  const WORKSPACE_SHORTCUT_MAP = {
    '1':      'telegram',
    'Digit1': 'telegram',
    '2':      'x',
    'Digit2': 'x',
    '3':      'whatsapp',
    'Digit3': 'whatsapp',
    '4':      'reddit',
    'Digit4': 'reddit'
  };

  function resolveShellInputShortcut(input, {platform = process.platform} = {}) {
    if(!input || input.type !== 'keyDown') {
      return null;
    }

    const isMac = platform === 'darwin';
    const primary = isMac ? Boolean(input.meta) : Boolean(input.control || input.meta);
    const alt = Boolean(input.alt);
    const shift = Boolean(input.shift);
    const key = typeof input.key === 'string' ? input.key : '';
    const lowerKey = key.toLowerCase();
    const code = typeof input.code === 'string' ? input.code : '';

    // Workspace switching: Ctrl/Cmd + 1..4
    if(primary && !alt && !shift) {
      const targetMode = WORKSPACE_SHORTCUT_MAP[code] || WORKSPACE_SHORTCUT_MAP[key];
      if(targetMode && isValidMode(targetMode)) {
        return {type: 'switchMode', mode: targetMode};
      }
    }

    // Chrome Back / Forward: Alt+Left/Right (Linux/Windows) and Cmd+[/] or Cmd+Left/Right (macOS)
    if((alt && !primary && !shift && (key === 'ArrowLeft' || code === 'ArrowLeft')) ||
      (isMac && primary && !alt && !shift && (key === '[' || code === 'BracketLeft' || key === 'ArrowLeft' || code === 'ArrowLeft'))) {
      return {type: 'back'};
    }
    if((alt && !primary && !shift && (key === 'ArrowRight' || code === 'ArrowRight')) ||
      (isMac && primary && !alt && !shift && (key === ']' || code === 'BracketRight' || key === 'ArrowRight' || code === 'ArrowRight'))) {
      return {type: 'forward'};
    }

    // Chrome Home: Alt+Home
    if(alt && !primary && !shift && (key === 'Home' || code === 'Home')) {
      return {type: 'home'};
    }

    // Chrome Reload / Hard Reload: Ctrl/Cmd+R, Ctrl/Cmd+Shift+R, F5, Ctrl+F5
    if((primary && !alt && (lowerKey === 'r' || code === 'KeyR')) ||
      (!alt && (key === 'F5' || code === 'F5'))) {
      const hard = shift || (primary && (key === 'F5' || code === 'F5'));
      return {type: 'reload', ignoreCache: hard};
    }

    // Chrome Zoom: Ctrl/Cmd + = / + / - / 0 (works both shifted and unshifted, including Ctrl+=)
    if(primary && !alt) {
      if(key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd') {
        return {type: 'zoom', delta: 1};
      }
      if(key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract') {
        return {type: 'zoom', delta: -1};
      }
      if(key === '0' || code === 'Digit0' || code === 'Numpad0') {
        return {type: 'zoom', delta: 0};
      }
    }

    return null;
  }

  function applyZoomShortcut(mode, delta) {
    if(mode === 'telegram' || mode === SHELL_TARGET) {
      const tgWc = getWebContents('telegram', {createIfMissing: false});
      const scaleDelta = delta === 0 ? 0 : (delta > 0 ? 5 : -5);
      tgWc?.executeJavaScript?.(`window.__ugramApplyScaleShortcut?.(${scaleDelta})`, true)?.catch?.(() => {});
      return;
    }

    if(isExternalMode(mode)) {
      const wc = getWebContents(mode, {createIfMissing: false});
      if(!isWebContentsUsable(wc) || typeof wc.setZoomLevel !== 'function') {
        return;
      }
      if(delta === 0) {
        wc.setZoomLevel(0);
        return;
      }
      const current = typeof wc.getZoomLevel === 'function' ? Number(wc.getZoomLevel()) || 0 : 0;
      const next = Math.max(-3, Math.min(3, Math.round((current + delta * 0.5) * 10) / 10));
      wc.setZoomLevel(next);
    }
  }

  function triggerNavigationBack(targetMode) {
    const mode = isValidMode(targetMode) ? targetMode : activeMode;
    if(isExternalMode(mode)) {
      goBack(mode);
      return;
    }
    const tgWc = getWebContents('telegram', {createIfMissing: false});
    if(isWebContentsUsable(tgWc)) {
      tgWc.executeJavaScript?.('window.appNavigationController?.back?.()', true)?.catch?.(() => {});
    }
  }

  function triggerNavigationForward(targetMode) {
    const mode = isValidMode(targetMode) ? targetMode : activeMode;
    if(isExternalMode(mode)) {
      goForward(mode);
    }
  }

  function triggerNavigationHome(targetMode) {
    const mode = isValidMode(targetMode) ? targetMode : activeMode;
    if(!isExternalMode(mode)) {
      return;
    }
    const homeUrl = EXTERNAL_SERVICE_CONFIG[mode]?.url;
    if(homeUrl) {
      void navigate(mode, homeUrl).catch(() => {});
    }
  }

  function bindWorkspaceShortcutInput(wc, viewMode = null) {
    if(!wc || typeof wc.on !== 'function') {
      return;
    }
    wc.on('before-input-event', (event, input) => {
      const resolved = resolveShellInputShortcut(input);
      if(!resolved) {
        return;
      }

      const effectiveMode = isValidMode(viewMode) ? viewMode : activeMode;

      if(resolved.type === 'switchMode') {
        event.preventDefault();
        void switchMode(resolved.mode);
        return;
      }

      if(resolved.type === 'back') {
        event.preventDefault();
        triggerNavigationBack(effectiveMode);
        return;
      }

      if(resolved.type === 'forward') {
        event.preventDefault();
        triggerNavigationForward(effectiveMode);
        return;
      }

      if(resolved.type === 'home') {
        if(!isExternalMode(effectiveMode)) {
          return;
        }
        event.preventDefault();
        triggerNavigationHome(effectiveMode);
        return;
      }

      if(resolved.type === 'reload') {
        if(effectiveMode === 'telegram' && !resolved.ignoreCache) {
          return;
        }
        event.preventDefault();
        reload(effectiveMode, {ignoreCache: resolved.ignoreCache});
        return;
      }

      if(resolved.type === 'zoom') {
        event.preventDefault();
        applyZoomShortcut(effectiveMode, resolved.delta);
      }
    });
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

    return clampBounds({
      x: base.x,
      y,
      width,
      height
    });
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
      const wc = hasIsolatedTelegramView
        ? getUsableWebContents(telegramView)
        : (isWindowUsable(mainWindow) ? mainWindow.webContents : null);
      const nav = getNavigationFlags(wc);
      const mounted = hasIsolatedTelegramView ? telegramMounted : true;

      return {
        target:       'telegram',
        mode:         'telegram',
        title:        sanitizeAppTitle(wc?.getTitle?.(), sanitizeAppTitle(telegramMeta.title, APP_TITLE)),
        url:          wc?.getURL?.() || telegramMeta.url,
        active:       activeMode === 'telegram',
        mounted,
        created:      hasIsolatedTelegramView ? !!wc : true,
        unreadCount:  telegramMeta.unreadCount,
        loading:      typeof wc?.isLoading === 'function' ? !!wc.isLoading() : telegramMeta.loading,
        bounds:       mounted ? getEffectiveBounds() : {x: 0, y: 0, width: 0, height: 0},
        canGoBack:    nav.canGoBack,
        canGoForward: nav.canGoForward
      };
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
      accountPopoverOpen,
      drawerRightInset,
      drawerTopInset,
      isolatedShell: hasIsolatedTelegramView,
      bounds:        getEffectiveBounds(),
      views:         viewSummaries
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
    getUsableWebContents(accountPopoverView)?.send?.(MULTIMODAL_CHANNELS.stateChanged, state);
    if(typeof onStateChange === 'function') {
      try {
        onStateChange(state);
      } catch(error) {
        console.warn('Failed to run multimodal onStateChange callback:', error);
      }
    }
  }

  function resolveAccountPopoverUrl() {
    const base = (typeof shellUrl === 'string' && shellUrl.trim())
      ? shellUrl.trim()
      : (mainWindow?.webContents?.getURL?.() || '');
    if(!base) {
      return '';
    }
    try {
      const parsed = new URL(base);
      parsed.searchParams.set('popover', 'accounts');
      return parsed.toString();
    } catch(error) {
      return '';
    }
  }

  function computeAccountPopoverBounds() {
    const contentBounds = mainWindow?.getContentBounds?.() || {x: 0, y: 0, width: 1280, height: 860};
    const maxWidth = Math.max(220, Math.min(360, contentBounds.width - 16));
    const width = Math.max(220, Math.min(maxWidth, Math.round(accountPopoverRect.width || ACCOUNT_POPOVER_WIDTH)));
    const maxHeight = Math.max(
      ACCOUNT_POPOVER_MIN_HEIGHT,
      Math.min(ACCOUNT_POPOVER_MAX_HEIGHT, contentBounds.height - DEFAULT_SHELL_BAR_HEIGHT - 8)
    );
    const height = Math.max(
      ACCOUNT_POPOVER_MIN_HEIGHT,
      Math.min(maxHeight, Math.round(accountPopoverRect.height || 180))
    );
    const maxX = Math.max(4, contentBounds.width - width - 4);
    const x = Math.max(4, Math.min(maxX, Math.round(accountPopoverRect.x || 0)));
    const maxY = Math.max(DEFAULT_SHELL_BAR_HEIGHT, contentBounds.height - height - 4);
    const y = Math.max(DEFAULT_SHELL_BAR_HEIGHT, Math.min(maxY, Math.round(accountPopoverRect.y || DEFAULT_SHELL_BAR_HEIGHT)));
    return clampBounds({x, y, width, height});
  }

  function closeAccountPopover({emit = true} = {}) {
    if(!accountPopoverOpen) {
      return false;
    }
    accountPopoverOpen = false;
    syncViewLayout();
    if(emit) {
      emitStateChange();
    }
    return true;
  }

  function ensureAccountPopoverView() {
    if(getUsableWebContents(accountPopoverView)) {
      return accountPopoverView;
    }

    const view = new WebContentsView({
      webPreferences: createBaseWebPreferences(isDev, {
        session:             session?.defaultSession,
        preload:             telegramPreloadPath,
        additionalArguments: ['--ugram-popover']
      })
    });

    view.setBackgroundColor?.('#00000000');

    const wc = view.webContents;
    const lockPopoverZoom = () => {
      wc.setZoomLevel?.(0);
      wc.setZoomFactor?.(1);
      wc.setVisualZoomLevelLimits?.(1, 1)?.catch?.(() => {});
    };
    lockPopoverZoom();
    wc.on?.('did-finish-load', () => {
      lockPopoverZoom();
      wc.send?.(MULTIMODAL_CHANNELS.stateChanged, getState());
    });

    wc.on?.('blur', () => {
      if(!accountPopoverOpen || destroyed) {
        return;
      }
      if(mainWindow?.webContents?.isFocused?.()) {
        return;
      }
      closeAccountPopover();
    });

    accountPopoverView = view;
    view.setVisible?.(false);

    const popoverUrl = resolveAccountPopoverUrl();
    if(popoverUrl && typeof wc.loadURL === 'function') {
      Promise.resolve(wc.loadURL(popoverUrl)).catch((error) => {
        console.warn(`Failed to load Account Popover view (${popoverUrl}):`, error);
      });
    }

    return view;
  }

  function setAccountPopover(input) {
    let nextOpen = accountPopoverOpen;
    if(input && typeof input === 'object') {
      if(input.open !== undefined) {
        nextOpen = !!input.open;
      }
      if(input.x !== undefined && Number.isFinite(Number(input.x))) {
        accountPopoverRect.x = Math.round(Number(input.x));
      }
      if(input.y !== undefined && Number.isFinite(Number(input.y))) {
        accountPopoverRect.y = Math.round(Number(input.y));
      }
      if(input.width !== undefined && Number.isFinite(Number(input.width)) && Number(input.width) > 0) {
        accountPopoverRect.width = Math.round(Number(input.width));
      }
      if(input.height !== undefined && Number.isFinite(Number(input.height)) && Number(input.height) > 0) {
        accountPopoverRect.height = Math.round(Number(input.height));
      }
    } else {
      nextOpen = !!input;
    }

    if(nextOpen) {
      const wasOpen = accountPopoverOpen;
      const view = ensureAccountPopoverView();
      accountPopoverOpen = true;
      syncViewLayout();
      if(!wasOpen) {
        getUsableWebContents(view)?.focus?.();
        emitStateChange();
      }
    } else {
      closeAccountPopover({emit: true});
    }

    return getState();
  }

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

    // Detach inactive views first so two native views never overlap.
    if(hasIsolatedTelegramView && !shouldMountTelegram && telegramView) {
      if(telegramMounted) {
        contentView?.removeChildView?.(telegramView);
        telegramMounted = false;
      }
      telegramView.setVisible?.(false);
    }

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

    let workspaceJustMounted = false;
    if(shouldMountTelegram) {
      const view = ensureTelegramView();
      if(getUsableWebContents(view)) {
        if(!telegramMounted) {
          contentView?.addChildView?.(view);
          telegramMounted = true;
          workspaceJustMounted = true;
        }
        view.setVisible?.(true);
        view.setBounds?.(effectiveBounds);
      }
    } else if(activeKey && !overlayVisible) {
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

    if(accountPopoverOpen && !overlayVisible) {
      const popoverView = ensureAccountPopoverView();
      if(getUsableWebContents(popoverView)) {
        const children = contentView?.children;
        const alreadyOnTop = accountPopoverMounted && !workspaceJustMounted &&
          (!Array.isArray(children) || children[children.length - 1] === popoverView);
        if(!alreadyOnTop) {
          if(accountPopoverMounted) {
            contentView?.removeChildView?.(popoverView);
          }
          contentView?.addChildView?.(popoverView);
          accountPopoverMounted = true;
        }
        popoverView.setVisible?.(true);
        popoverView.setBounds?.(computeAccountPopoverBounds());
      }
    } else if(accountPopoverView) {
      if(accountPopoverMounted) {
        contentView?.removeChildView?.(accountPopoverView);
        accountPopoverMounted = false;
      }
      accountPopoverView.setVisible?.(false);
    }
  }

  function buildContextMenuTemplate(mode, webContents, params, accountId = DEFAULT_ACCOUNT_ID) {
    const template = [];
    const selectionText = typeof params?.selectionText === 'string' ? params.selectionText.trim() : '';
    const linkURL = typeof params?.linkURL === 'string' ? params.linkURL : '';
    const srcURL = typeof params?.srcURL === 'string' ? params.srcURL : '';
    const pageURL = typeof params?.pageURL === 'string' ? params.pageURL : (webContents.getURL?.() || '');
    const mediaType = typeof params?.mediaType === 'string' ? params.mediaType : 'none';

    if(params?.isEditable) {
      template.push(
        {label: 'Cut', role: 'cut', enabled: params?.editFlags?.canCut !== false},
        {label: 'Copy', role: 'copy', enabled: params?.editFlags?.canCopy !== false},
        {label: 'Paste', role: 'paste', enabled: params?.editFlags?.canPaste !== false},
        {label: 'Select All', role: 'selectAll'}
      );
    } else if(selectionText) {
      template.push({label: 'Copy', role: 'copy'});
    }

    if(linkURL) {
      template.push({
        label: 'Open Link in Browser',
        click: () => openExternal?.(linkURL)
      });
    }

    if(template.length > 0) {
      template.push({type: 'separator'});
    }

    const emitBridgeShare = (target, extra = {}) => {
      if(typeof shareHandler !== 'function') {
        return;
      }

      const payload = {
        source:          mode,
        sourceAccountId: accountId,
        target,
        text:            selectionText,
        url:             linkURL || pageURL,
        srcURL:          srcURL || undefined,
        title:           webContents.getTitle?.() || EXTERNAL_SERVICE_CONFIG[mode].title,
        kind:            srcURL && mediaType === 'image' ? 'media' : undefined,
        ...extra
      };

      Promise.resolve(shareHandler(payload)).catch((error) => {
        console.warn('Failed to forward context menu share:', error);
      });
    };

    template.push({
      label: 'Share to Telegram',
      click: () => emitBridgeShare('telegram')
    });

    for(const service of Object.values(EXTERNAL_SERVICE_CONFIG)) {
      if(service.mode === mode) {
        continue;
      }
      template.push({
        label: `Share to ${service.title}`,
        click: () => emitBridgeShare(service.mode)
      });
    }

    template.push({
      label: 'Save to Ugram Bridge',
      click: () => emitBridgeShare('bridge', {switchTab: false})
    });

    if(isDev) {
      template.push(
        {type: 'separator'},
        {
          label: 'Inspect Element',
          click: () => webContents.inspectElement?.(params?.x || 0, params?.y || 0)
        }
      );
    }

    return template;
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

  function ensureTelegramView() {
    if(!hasIsolatedTelegramView) {
      return null;
    }

    if(getUsableWebContents(telegramView)) {
      return telegramView;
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

    // Lock Chromium page zoom to 1.0 on Telegram view so Ctrl+/-/0 uses Ugram's
    // persistent Interface Scale setting instead of breaking split-view layout.
    const lockTelegramZoom = () => {
      wc.setZoomLevel?.(0);
      wc.setZoomFactor?.(1);
      wc.setVisualZoomLevelLimits?.(1, 1)?.catch?.(() => {});
    };
    lockTelegramZoom();
    wc.on?.('did-finish-load', lockTelegramZoom);
    attachConsoleCapture('telegram', wc);
    bindWorkspaceShortcutInput(wc, 'telegram');
    wc.on?.('focus', () => {
      if(accountPopoverOpen) {
        closeAccountPopover();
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

    telegramPipSupport = attachPipWindowSupport({
      webContents: wc,
      isDev,
      iconPath,
      openExternal: routeOrOpenExternal
    });

    wc.on?.('will-navigate', (event, url) => {
      if(typeof isAllowedTelegramNavigation !== 'function') {
        return;
      }
      if(isAllowedTelegramNavigation(url)) {
        return;
      }
      event.preventDefault();
      routeOrOpenExternal(url);
    });

    attachMetaListeners(wc, telegramMeta, {isTelegram: true});

    telegramView = view;
    view.setVisible?.(false);

    if(typeof wc.loadURL === 'function') {
      Promise.resolve(wc.loadURL(telegramUrl)).catch((error) => {
        console.warn(`Failed to load Telegram view (${telegramUrl}):`, error);
      });
    }

    return view;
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
    bindWorkspaceShortcutInput(wc, mode);
    wc.on?.('focus', () => {
      if(accountPopoverOpen) {
        closeAccountPopover();
      }
    });

    bindServiceNavigation({wc, mode, mainWindow, dialog, openExternal, routeCrossLink});

    wc.on?.('context-menu', (_event, params) => {
      if(!Menu || typeof Menu.buildFromTemplate !== 'function') {
        return;
      }

      const menu = Menu.buildFromTemplate(buildContextMenuTemplate(mode, wc, params, resolvedAccountId));
      menu.popup?.({window: mainWindow});
    });

    wc.on?.('dom-ready', () => {
      wc.executeJavaScript?.(SERVICE_NOTIFICATION_HOOK_SCRIPT, true)?.catch?.(() => {});
    });

    attachMetaListeners(wc, ensureAccountMeta(mode, resolvedAccountId));

    views.set(viewKey, view);
    view.setVisible?.(false);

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

  function getWebContents(target = 'telegram', {createIfMissing = true, accountId} = {}) {
    const normalizedTarget = normalizeTargetMode(target);
    if(isShellTarget(normalizedTarget)) {
      if(!isWindowUsable(mainWindow)) {
        throw new Error('Main window is not available');
      }
      return mainWindow.webContents;
    }

    if(normalizedTarget === 'telegram') {
      if(hasIsolatedTelegramView) {
        return getUsableWebContents(createIfMissing ? ensureTelegramView() : telegramView);
      }
      if(!isWindowUsable(mainWindow)) {
        throw new Error('Main window is not available');
      }
      return mainWindow.webContents;
    }

    if(!isExternalMode(normalizedTarget)) {
      throw new Error(`Unsupported target view: ${target}`);
    }

    const resolvedAccountId = resolveAccountId(normalizedTarget, accountId);
    const viewKey = makeViewKey(normalizedTarget, resolvedAccountId);
    const view = createIfMissing ? ensureView(normalizedTarget, resolvedAccountId) : views.get(viewKey);
    return getUsableWebContents(view);
  }

  function listAccounts(mode) {
    if(mode !== undefined && mode !== null && mode !== '') {
      if(!isExternalMode(mode)) {
        throw new Error(`Unsupported external view mode: ${mode}`);
      }
      const summary = buildViewSummary(mode);
      return {
        mode,
        activeAccountId: summary.activeAccountId,
        accounts:        summary.accounts
      };
    }

    const result = {};
    for(const externalMode of Object.keys(EXTERNAL_SERVICE_CONFIG)) {
      const summary = buildViewSummary(externalMode);
      result[externalMode] = {
        mode:            externalMode,
        activeAccountId: summary.activeAccountId,
        accounts:        summary.accounts
      };
    }
    return result;
  }

  function withAccountState(mode, accountId) {
    const state = getState();
    return {
      ...state,
      account: state.views[mode].accounts.find((acc) => acc.id === accountId)
    };
  }

  async function addAccount(mode, options = {}) {
    if(!isExternalMode(mode)) {
      throw new Error(`Unsupported external view mode: ${mode}`);
    }

    ensureModeAccountStore(mode);
    const opts = typeof options === 'string' ? {label: options} : (options || {});
    const existingIds = new Set(accountStore.accounts[mode].map((acc) => acc.id));

    let index = accountStore.accounts[mode].length + 1;
    while(existingIds.has(`acc-${index}`)) {
      index += 1;
    }
    const id = `acc-${index}`;

    const label = opts.label !== undefined ? validateAccountLabel(opts.label) : `Account ${index}`;

    accountStore.accounts[mode].push({id, label});
    accountStore.activeAccounts[mode] = id;
    ensureAccountMeta(mode, id);
    ensureView(mode, id);

    if(opts.switchMode) {
      activeMode = mode;
    }

    syncViewLayout();
    saveAccountsStore();
    emitStateChange();

    return withAccountState(mode, id);
  }

  async function switchAccount(mode, accountId, options = {}) {
    if(!isExternalMode(mode)) {
      throw new Error(`Unsupported external view mode: ${mode}`);
    }

    const resolvedId = resolveAccountId(mode, accountId);
    accountStore.activeAccounts[mode] = resolvedId;
    ensureView(mode, resolvedId);

    if(options?.switchMode) {
      activeMode = mode;
    }

    syncViewLayout();
    saveAccountsStore();
    emitStateChange();

    return withAccountState(mode, resolvedId);
  }

  async function renameAccount(mode, accountId, label) {
    if(!isExternalMode(mode)) {
      throw new Error(`Unsupported external view mode: ${mode}`);
    }

    const resolvedId = resolveAccountId(mode, accountId);
    const trimmed = validateAccountLabel(label);

    const entry = accountStore.accounts[mode].find((acc) => acc.id === resolvedId);
    entry.label = trimmed;

    saveAccountsStore();
    emitStateChange();

    return withAccountState(mode, resolvedId);
  }

  async function removeAccount(mode, accountId) {
    if(!isExternalMode(mode)) {
      throw new Error(`Unsupported external view mode: ${mode}`);
    }

    if(accountId === DEFAULT_ACCOUNT_ID) {
      throw new Error('Cannot remove the default account');
    }

    ensureModeAccountStore(mode);
    const idx = accountStore.accounts[mode].findIndex((acc) => acc.id === accountId);
    if(idx === -1) {
      throw new Error(`Account not found for ${mode}: ${accountId}`);
    }

    accountStore.accounts[mode].splice(idx, 1);

    const viewKey = makeViewKey(mode, accountId);
    const view = views.get(viewKey);
    if(view) {
      const contentView = isWindowUsable(mainWindow) ? mainWindow.contentView : null;
      disposeView(view, mountedViews.has(viewKey), contentView);
      mountedViews.delete(viewKey);
      views.delete(viewKey);
    }
    accountMeta.delete(viewKey);

    if(accountStore.activeAccounts[mode] === accountId) {
      accountStore.activeAccounts[mode] = DEFAULT_ACCOUNT_ID;
      if(activeMode === mode) {
        ensureView(mode, DEFAULT_ACCOUNT_ID);
      }
    }

    syncViewLayout();
    saveAccountsStore();
    emitStateChange();

    return {
      ...getState(),
      removedAccountId: accountId
    };
  }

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
    if(accountPopoverOpen) {
      accountPopoverOpen = false;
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
      if(mainWindow.isMinimized?.()) {
        mainWindow.restore?.();
      }
      if(!mainWindow.isVisible?.()) {
        mainWindow.show?.();
      }
      mainWindow.focus?.();
    }

    if(overlayVisible) {
      overlayVisible = false;
    }
    if(accountPopoverOpen) {
      accountPopoverOpen = false;
    }

    let state;
    if(isExternalMode(normalizedMode) && accountId !== undefined && accountId !== null && accountId !== '') {
      state = await switchAccount(normalizedMode, accountId, {switchMode: true});
    } else {
      state = await switchMode(normalizedMode);
    }

    const activeWc = getWebContents(normalizedMode, {createIfMissing: false, accountId});
    activeWc?.focus?.();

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
      if(input.hideView !== undefined) {
        nextOverlay = !!input.hideView;
      } else if(input.open !== undefined) {
        nextOverlay = !!input.open;
      }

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

  async function navigate(target, url, options = {}) {
    if(typeof url !== 'string' || !url.trim()) {
      throw new Error('Navigation URL must be a non-empty string');
    }

    const parsed = parseHttpUrl(url);
    if(!parsed) {
      let rawProtocol;
      try {
        rawProtocol = new URL(url).protocol;
      } catch(error) {
        throw new Error(`Invalid navigation URL: ${url}`);
      }
      throw new Error(`Unsupported URL protocol: ${rawProtocol}`);
    }

    const wc = getWebContents(target, {createIfMissing: true, accountId: options?.accountId});
    await wc.loadURL(parsed.toString());
    emitStateChange();

    return buildViewSummary(normalizeTargetMode(target));
  }

  function reload(target = 'telegram', options = {}) {
    const wc = getWebContents(target, {createIfMissing: true, accountId: options?.accountId});
    if(options?.ignoreCache && typeof wc.reloadIgnoringCache === 'function') {
      wc.reloadIgnoringCache();
    } else {
      wc.reload?.();
    }

    return buildViewSummary(normalizeTargetMode(target));
  }

  function stepHistory(target, direction, options = {}) {
    const wc = getWebContents(target, {createIfMissing: false, accountId: options?.accountId});
    const normalized = normalizeTargetMode(target);
    if(!wc) {
      return buildViewSummary(normalized);
    }

    const checkMethod = direction === 'back' ? 'canGoBack' : 'canGoForward';
    const goMethod = direction === 'back' ? 'goBack' : 'goForward';
    if(wc.navigationHistory?.[checkMethod]?.()) {
      wc.navigationHistory[goMethod]();
    } else if(wc[checkMethod]?.()) {
      wc[goMethod]();
    }

    return buildViewSummary(normalized);
  }

  function goBack(target = 'telegram', options = {}) {
    return stepHistory(target, 'back', options);
  }

  function goForward(target = 'telegram', options = {}) {
    return stepHistory(target, 'forward', options);
  }

  async function isServiceLoggedIn(mode, accountId) {
    if(mode === 'telegram') {
      return true;
    }
    if(!isExternalMode(mode)) {
      return false;
    }
    const resolvedAccountId = resolveAccountId(mode, accountId);
    const viewKey = makeViewKey(mode, resolvedAccountId);
    const existingView = views.get(viewKey);
    const existingWc = getUsableWebContents(existingView);
    if(existingWc) {
      const currentUrl = String(existingWc.getURL?.() || '').toLowerCase();
      if(mode === 'x' && currentUrl && !/\/i\/flow\/login|\/login\b/.test(currentUrl)) {
        // Also verify auth cookie when available, otherwise trust active non-login page
        const ses = existingWc.session;
        if(ses?.cookies?.get) {
          try {
            const cookies = await ses.cookies.get({domain: 'x.com'});
            if(Array.isArray(cookies)) {
              return cookies.some((c) => c.name === 'auth_token' || c.name === 'twid');
            }
          } catch(_error) {}
        }
        return true;
      }
      if(mode === 'reddit' && currentUrl && !/\/login\b|\/register\b/.test(currentUrl)) {
        const ses = existingWc.session;
        if(ses?.cookies?.get) {
          try {
            const cookies = await ses.cookies.get({domain: 'reddit.com'});
            if(Array.isArray(cookies)) {
              return cookies.some((c) => c.name === 'reddit_session' || c.name === 'token_v2');
            }
          } catch(_error) {}
        }
        return true;
      }
      if(mode === 'whatsapp' && currentUrl.includes('web.whatsapp.com')) {
        try {
          const loggedIn = await existingWc.executeJavaScript(
            'Boolean(document.querySelector("#pane-side, [data-testid=\\"chat-list\\"], [aria-label*=\\"Chat list\\" i]"))',
            true
          );
          if(loggedIn) {
            return true;
          }
        } catch(_error) {}
      }
    }

    const partition = getServicePartition(mode, resolvedAccountId);
    const ses = session?.fromPartition?.(partition);
    if(ses?.cookies?.get) {
      try {
        if(mode === 'x') {
          const cookies = await ses.cookies.get({domain: 'x.com'});
          if(Array.isArray(cookies) && cookies.some((c) => c.name === 'auth_token' || c.name === 'twid')) {
            return true;
          }
        } else if(mode === 'reddit') {
          const cookies = await ses.cookies.get({domain: 'reddit.com'});
          if(Array.isArray(cookies) && cookies.some((c) => c.name === 'reddit_session' || c.name === 'token_v2')) {
            return true;
          }
        } else if(mode === 'whatsapp') {
          const cookies = await ses.cookies.get({domain: 'whatsapp.com'});
          if(Array.isArray(cookies) && cookies.length > 0) {
            return true;
          }
          // WhatsApp Web stores credentials in IndexedDB/LocalStorage under Partitions/<partition>
          if(accountsStorePath) {
            const partitionDir = path.join(path.dirname(accountsStorePath), 'Partitions', partition.replace(/^persist:/, ''));
            const idbDir = path.join(partitionDir, 'IndexedDB');
            if(fs.existsSync(idbDir) && fs.readdirSync(idbDir).length > 0) {
              return true;
            }
          }
        }
      } catch(_error) {}
    }

    return false;
  }

  async function routeCrossLink(urlString, options = {}) {
    const resolved = resolveCrossWorkspaceLink(urlString);
    if(!resolved) {
      return false;
    }

    if(resolved.mode === 'telegram') {
      await focusWorkspace('telegram');
      const tgWc = getWebContents('telegram', {createIfMissing: true});
      if(isWebContentsUsable(tgWc)) {
        const serializedUrl = JSON.stringify(resolved.url);
        try {
          const opened = await tgWc.executeJavaScript(
            `(async () => {
              const im = window.appImManager;
              if(im && typeof im.openUrl === 'function') {
                await im.openUrl(${serializedUrl});
                return true;
              }
              return false;
            })()`,
            true
          );
          if(opened) {
            return true;
          }
        } catch(_error) {}
      }
      return true;
    }

    const loggedIn = options.force || !resolved.requiresLogin || await isServiceLoggedIn(resolved.mode);
    if(!loggedIn) {
      return false;
    }

    await focusWorkspace(resolved.mode);
    const wc = getWebContents(resolved.mode, {createIfMissing: true});
    if(isWebContentsUsable(wc) && typeof wc.loadURL === 'function') {
      await wc.loadURL(resolved.url);
      return true;
    }

    return false;
  }

  function openExternalView(target) {
    const normalizedTarget = target || activeMode;
    if(!isValidMode(normalizedTarget)) {
      throw new Error(`Unsupported target view: ${normalizedTarget}`);
    }

    const summary = buildViewSummary(normalizedTarget);
    const url = summary.url || EXTERNAL_SERVICE_CONFIG[normalizedTarget]?.url;
    if(url) {
      openExternal?.(url);
    }

    return {target: normalizedTarget, url};
  }

  function openDevTools(target = 'telegram', options = {}) {
    const wc = getWebContents(target, {createIfMissing: true, accountId: options?.accountId});
    wc.openDevTools?.({mode: options?.mode || 'detach'});
    return {target: normalizeTargetMode(target), opened: true};
  }

  async function injectScript(target, code, options = {}) {
    if(typeof code !== 'string' || !code.trim()) {
      throw new Error('Script code must be a non-empty string');
    }

    const wc = getWebContents(target, {createIfMissing: true, accountId: options?.accountId});
    return await wc.executeJavaScript(code, true);
  }

  function waitForViewReady(webContents, timeoutMs = 4000) {
    if(!webContents || typeof webContents.isLoading !== 'function' || !webContents.isLoading()) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        webContents.removeListener?.('did-finish-load', done);
        webContents.removeListener?.('did-stop-loading', done);
        resolve();
      };
      const timer = setTimeout(done, timeoutMs);
      webContents.once?.('did-finish-load', done);
      webContents.once?.('did-stop-loading', done);
    });
  }

  async function deliverShareToView(mode, item, {timeoutMs = 5000, accountId} = {}) {
    if(!isExternalMode(mode)) {
      throw new Error(`Cannot deliver service share to mode: ${mode}`);
    }

    const view = ensureView(mode, accountId);
    const wc = view.webContents;
    await waitForViewReady(wc, Math.min(timeoutMs, 3000));

    const requestId = `share-${Date.now()}-${++deliveryCounter}`;

    return await new Promise((resolve) => {
      const timer = setTimeout(() => {
        pendingDeliveries.delete(requestId);
        resolve({
          delivered: false,
          method:    'timeout',
          reason:    `Timed out waiting for ${mode} view to accept share`
        });
      }, timeoutMs);

      pendingDeliveries.set(requestId, (result) => {
        clearTimeout(timer);
        pendingDeliveries.delete(requestId);
        resolve(result || {delivered: false, method: 'unknown', reason: 'Empty service response'});
      });

      wc.send?.(SERVICE_INTERNAL_CHANNELS.receiveShare, {requestId, mode, item});
    });
  }

  function getConsoleLogs(target, {limit = MAX_CONSOLE_ENTRIES, clear = false} = {}) {
    const safeLimit = Math.max(1, Math.min(MAX_CONSOLE_ENTRIES, Number(limit) || MAX_CONSOLE_ENTRIES));

    if(!target) {
      const result = {};
      for(const mode of MULTIMODAL_MODES) {
        result[mode] = consoleBuffers[mode].slice(-safeLimit);
        if(clear) {
          consoleBuffers[mode].length = 0;
        }
      }
      return result;
    }

    const normalizedTarget = normalizeTargetMode(target);
    if(!isValidControlTarget(normalizedTarget)) {
      throw new Error(`Unsupported console target: ${target}`);
    }

    const entries = consoleBuffers[normalizedTarget].slice(-safeLimit);
    if(clear) {
      consoleBuffers[normalizedTarget].length = 0;
    }

    return {
      target: normalizedTarget,
      entries
    };
  }

  function refreshConfig(overrideConstants) {
    if(destroyed) {
      return {
        modes:        [...MULTIMODAL_MODES],
        addedModes:   [],
        shareTargets: [...SHARE_TARGETS],
        refreshedAt:  Date.now()
      };
    }

    let fresh = overrideConstants;
    if(!fresh) {
      const resolvedPath = require.resolve('./multimodalConstants');
      delete require.cache[resolvedPath];
      fresh = require('./multimodalConstants');
    }

    if(!Array.isArray(fresh?.MULTIMODAL_MODES) || !fresh?.EXTERNAL_SERVICE_CONFIG || typeof fresh.EXTERNAL_SERVICE_CONFIG !== 'object') {
      throw new Error('Invalid multimodalConstants module during refreshConfig');
    }

    const previousModes = new Set(MULTIMODAL_MODES);
    const addedModes = [];

    // Mutate the original exported collections in place so already-loaded
    // consumers (such as shareBridge and existing session permission handlers)
    // immediately observe new modes, share targets, and allowed hosts.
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

  // Attach console capture & consolidated Chrome/workspace shortcuts (including mouse Back/Forward buttons)
  const onAppCommand = (_event, cmd) => {
    if(cmd === 'browser-backward') {
      triggerNavigationBack(activeMode);
    } else if(cmd === 'browser-forward') {
      triggerNavigationForward(activeMode);
    }
  };
  const onWindowBlur = () => {
    if(accountPopoverOpen) {
      closeAccountPopover();
    }
  };
  mainWindow?.on?.('app-command', onAppCommand);
  mainWindow?.on?.('blur', onWindowBlur);

  if(hasIsolatedTelegramView) {
    if(mainWindow?.webContents) {
      attachConsoleCapture(SHELL_TARGET, mainWindow.webContents);
      bindWorkspaceShortcutInput(mainWindow.webContents, null);
    }
    ensureTelegramView();
    syncViewLayout();
  } else if(mainWindow?.webContents) {
    attachConsoleCapture('telegram', mainWindow.webContents);
    bindWorkspaceShortcutInput(mainWindow.webContents, 'telegram');
  }

  // Service preload internal listeners
  const onServiceBadge = (event, payload) => {
    const match = findViewBySender(event?.sender);
    if(!match) {
      return;
    }

    const meta = ensureAccountMeta(match.mode, match.accountId);
    const unreadCount = Math.max(0, Number.parseInt(payload?.unreadCount, 10) || 0);
    meta.unreadCount = unreadCount;
    if(typeof payload?.title === 'string' && payload.title) {
      meta.title = payload.title;
    }
    emitStateChange();
  };

  const onServiceShare = (event, payload) => {
    const match = findViewBySender(event?.sender);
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
  };

  const onServiceReceiveShareResult = (_event, payload) => {
    const resolver = pendingDeliveries.get(payload?.requestId);
    if(resolver) {
      resolver(payload?.result);
    }
  };

  const onServiceNotificationClick = (event) => {
    const match = findViewBySender(event?.sender);
    if(!match) {
      return;
    }

    void focusWorkspace(match.mode, match.accountId).catch((error) => {
      console.warn(`Failed to focus workspace from notification click (${match.mode}:${match.accountId}):`, error);
    });
  };

  const registeredHandlers = [];

  function registerIpc() {
    if(!ipcMain) {
      return;
    }

    const bindHandle = (channel, handler) => {
      ipcMain.handle(channel, handler);
      registeredHandlers.push(['handle', channel, handler]);
    };

    bindHandle(MULTIMODAL_CHANNELS.getState, () => getState());
    bindHandle(MULTIMODAL_CHANNELS.switchMode, (_event, mode) => switchMode(mode));
    bindHandle(MULTIMODAL_CHANNELS.focusWorkspace, (_event, payload) => {
      if(payload && typeof payload === 'object') {
        return focusWorkspace(payload.mode || activeMode, payload.accountId);
      }
      return focusWorkspace(payload || activeMode);
    });
    bindHandle(MULTIMODAL_CHANNELS.setBounds, (_event, rect) => setBounds(rect));
    bindHandle(MULTIMODAL_CHANNELS.setOverlayVisible, (_event, visible) => setOverlayVisible(visible));
    bindHandle(MULTIMODAL_CHANNELS.setDrawerInset, (_event, rightInset) => setDrawerInset(rightInset));
    bindHandle(MULTIMODAL_CHANNELS.setAccountPopover, (_event, payload) => setAccountPopover(payload));
    bindHandle(MULTIMODAL_CHANNELS.navigate, (_event, payload) => navigate(payload?.target || activeMode, payload?.url));
    bindHandle(MULTIMODAL_CHANNELS.reload, (_event, payload) => reload(payload?.target || activeMode, payload));
    bindHandle(MULTIMODAL_CHANNELS.goBack, (_event, target) => goBack(target || activeMode));
    bindHandle(MULTIMODAL_CHANNELS.goForward, (_event, target) => goForward(target || activeMode));
    bindHandle(MULTIMODAL_CHANNELS.openExternalView, (_event, target) => openExternalView(target || activeMode));
    bindHandle(MULTIMODAL_CHANNELS.addAccount, (_event, payload) => addAccount(payload?.mode || activeMode, payload));
    bindHandle(MULTIMODAL_CHANNELS.switchAccount, (_event, payload) => switchAccount(payload?.mode || activeMode, payload?.accountId, payload));
    bindHandle(MULTIMODAL_CHANNELS.renameAccount, (_event, payload) => renameAccount(payload?.mode || activeMode, payload?.accountId, payload?.label));
    bindHandle(MULTIMODAL_CHANNELS.removeAccount, (_event, payload) => removeAccount(payload?.mode || activeMode, payload?.accountId));

    ipcMain.on(SERVICE_INTERNAL_CHANNELS.badge, onServiceBadge);
    ipcMain.on(SERVICE_INTERNAL_CHANNELS.share, onServiceShare);
    ipcMain.on(SERVICE_INTERNAL_CHANNELS.receiveShareResult, onServiceReceiveShareResult);
    ipcMain.on(SERVICE_INTERNAL_CHANNELS.notificationClick, onServiceNotificationClick);
    registeredHandlers.push(
      ['on', SERVICE_INTERNAL_CHANNELS.badge, onServiceBadge],
      ['on', SERVICE_INTERNAL_CHANNELS.share, onServiceShare],
      ['on', SERVICE_INTERNAL_CHANNELS.receiveShareResult, onServiceReceiveShareResult],
      ['on', SERVICE_INTERNAL_CHANNELS.notificationClick, onServiceNotificationClick]
    );
  }

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;

    mainWindow?.removeListener?.('app-command', onAppCommand);
    mainWindow?.removeListener?.('blur', onWindowBlur);

    for(const resolve of pendingDeliveries.values()) {
      resolve({delivered: false, method: 'aborted', reason: 'Multimodal shell destroyed'});
    }
    pendingDeliveries.clear();

    if(ipcMain) {
      for(const [kind, channel, handler] of registeredHandlers) {
        if(kind === 'handle') {
          ipcMain.removeHandler?.(channel);
        } else {
          ipcMain.removeListener?.(channel, handler);
        }
      }
      registeredHandlers.length = 0;
    }

    const contentView = isWindowUsable(mainWindow) ? mainWindow.contentView : null;
    if(telegramPipSupport) {
      telegramPipSupport.closeAll();
      telegramPipSupport = null;
    }
    if(accountPopoverView) {
      disposeView(accountPopoverView, accountPopoverMounted, contentView);
      accountPopoverMounted = false;
      accountPopoverOpen = false;
      accountPopoverView = null;
    }
    if(telegramView) {
      disposeView(telegramView, telegramMounted, contentView);
      telegramMounted = false;
      telegramView = null;
    }

    for(const [viewKey, view] of views.entries()) {
      disposeView(view, mountedViews.has(viewKey), contentView);
      mountedViews.delete(viewKey);
    }

    views.clear();
  }

  registerIpc();

  return {
    addAccount,
    cleanUserAgent,
    deliverShareToView,
    destroy,
    ensureTelegramView,
    ensureView,
    focusWorkspace,
    getConsoleLogs,
    getState,
    getWebContents,
    goBack,
    goForward,
    injectScript,
    listAccounts,
    listViews,
    navigate,
    openDevTools,
    openExternalView,
    routeCrossLink,
    isServiceLoggedIn,
    refreshConfig,
    reload,
    removeAccount,
    renameAccount,
    setAccountPopover,
    setBounds,
    setDrawerInset,
    setOverlayOpen:    setOverlayVisible,
    setOverlayVisible,
    setShareHandler,
    switchAccount,
    switchMode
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
