const path = require('node:path');

const MULTIMODAL_MODES = ['telegram', 'x', 'whatsapp'];
const MAX_CONSOLE_ENTRIES = 200;

const EXTERNAL_SERVICE_CONFIG = {
  x: {
    mode:         'x',
    title:        'X',
    url:          'https://x.com/home',
    partition:    'persist:ugram-x',
    allowedHosts: ['x.com', 'twitter.com', 'accounts.google.com', 'appleid.apple.com']
  },
  whatsapp: {
    mode:         'whatsapp',
    title:        'WhatsApp',
    url:          'https://web.whatsapp.com/',
    partition:    'persist:ugram-whatsapp',
    allowedHosts: ['web.whatsapp.com', 'whatsapp.com']
  }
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
  stateChanged:      'ugram-multimodal-state-changed'
};

const SERVICE_INTERNAL_CHANNELS = {
  badge:              'ugram-service-badge',
  share:              'ugram-service-share',
  receiveShare:       'ugram-service-receive-share',
  receiveShareResult: 'ugram-service-receive-share-result'
};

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

function isValidMode(mode) {
  return MULTIMODAL_MODES.includes(mode);
}

function isExternalMode(mode) {
  return Object.prototype.hasOwnProperty.call(EXTERNAL_SERVICE_CONFIG, mode);
}

function isAllowedServiceUrl(mode, urlString) {
  const config = EXTERNAL_SERVICE_CONFIG[mode];
  if(!config || typeof urlString !== 'string') {
    return false;
  }

  try {
    const parsed = new URL(urlString);
    if(parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }

    const hostname = parsed.hostname.toLowerCase();
    return config.allowedHosts.some((host) => hostname === host || hostname.endsWith(`.${host}`));
  } catch(error) {
    return false;
  }
}

function clampBounds(rect) {
  if(!rect || typeof rect !== 'object') {
    return {x: 0, y: 0, width: 0, height: 0};
  }

  const toNonNegativeInt = (value) => {
    const numeric = Number(value);
    if(!Number.isFinite(numeric)) {
      return 0;
    }
    return Math.max(0, Math.round(numeric));
  };

  return {
    x:      toNonNegativeInt(rect.x),
    y:      toNonNegativeInt(rect.y),
    width:  toNonNegativeInt(rect.width),
    height: toNonNegativeInt(rect.height)
  };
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
  if(!webContents || webContents.isDestroyed?.()) {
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

function configureServiceSession(ses, cleanUserAgent, {mode, desktopCapturer} = {}) {
  if(!ses) {
    return;
  }

  if(cleanUserAgent && typeof ses.setUserAgent === 'function') {
    ses.setUserAgent(cleanUserAgent);
  }

  if(typeof ses.setPermissionRequestHandler === 'function') {
    ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
      const origin = details?.requestingUrl || details?.securityOrigin || webContents?.getURL?.() || '';
      const allowed = ALLOWED_SERVICE_PERMISSIONS.has(permission) && (!mode || isTrustedOriginForMode(mode, origin));
      callback(allowed);
    });
  }

  if(typeof ses.setPermissionCheckHandler === 'function') {
    ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
      const origin = requestingOrigin || webContents?.getURL?.() || '';
      return ALLOWED_SERVICE_PERMISSIONS.has(permission) && (!mode || isTrustedOriginForMode(mode, origin));
    });
  }

  if(typeof ses.setDisplayMediaRequestHandler === 'function') {
    ses.setDisplayMediaRequestHandler(async(request, callback) => {
      try {
        const origin = request?.securityOrigin || request?.frame?.url || '';
        if(mode && origin && !isTrustedOriginForMode(mode, origin)) {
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

function createMultimodalShell({
  mainWindow,
  WebContentsView,
  session,
  Menu,
  ipcMain,
  desktopCapturer,
  openExternal,
  isDev = false,
  servicePreloadPath = path.join(__dirname, 'servicePreload.js'),
  onShareFromView
}) {
  const cleanUserAgent = computeCleanUserAgent(session?.defaultSession?.getUserAgent?.() || '');
  const views = new Map();
  const mountedViews = new Set();
  const configuredPartitions = new Set();
  const pendingDeliveries = new Map();
  const consoleBuffers = {
    telegram: [],
    x:        [],
    whatsapp: []
  };
  const viewMeta = {
    telegram: {
      mode:        'telegram',
      title:       'Telegram',
      url:         '',
      unreadCount: 0,
      loading:     false
    },
    x: {
      mode:        'x',
      title:       EXTERNAL_SERVICE_CONFIG.x.title,
      url:         EXTERNAL_SERVICE_CONFIG.x.url,
      unreadCount: 0,
      loading:     false
    },
    whatsapp: {
      mode:        'whatsapp',
      title:       EXTERNAL_SERVICE_CONFIG.whatsapp.title,
      url:         EXTERNAL_SERVICE_CONFIG.whatsapp.url,
      unreadCount: 0,
      loading:     false
    }
  };

  let activeMode = 'telegram';
  let overlayVisible = false;
  let bounds = null;
  let destroyed = false;
  let deliveryCounter = 0;
  let shareHandler = onShareFromView || null;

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
    if(bounds) {
      return bounds;
    }

    const contentBounds = mainWindow?.getContentBounds?.();
    if(contentBounds) {
      return clampBounds({x: 0, y: 0, width: contentBounds.width, height: contentBounds.height});
    }

    return {x: 0, y: 0, width: 0, height: 0};
  }

  function buildViewSummary(mode) {
    const meta = viewMeta[mode];

    if(mode === 'telegram') {
      const wc = !mainWindow?.isDestroyed?.() ? mainWindow.webContents : null;
      const nav = getNavigationFlags(wc);

      return {
        target:       'telegram',
        mode:         'telegram',
        title:        wc?.getTitle?.() || meta.title,
        url:          wc?.getURL?.() || meta.url,
        active:       activeMode === 'telegram',
        mounted:      true,
        created:      true,
        unreadCount:  meta.unreadCount,
        loading:      typeof wc?.isLoading === 'function' ? !!wc.isLoading() : meta.loading,
        bounds:       getEffectiveBounds(),
        canGoBack:    nav.canGoBack,
        canGoForward: nav.canGoForward
      };
    }

    const view = views.get(mode);
    const wc = view && !view.webContents?.isDestroyed?.() ? view.webContents : null;
    const nav = getNavigationFlags(wc);
    const mounted = mountedViews.has(mode);

    return {
      target:       mode,
      mode,
      title:        wc?.getTitle?.() || meta.title,
      url:          wc?.getURL?.() || meta.url,
      active:       activeMode === mode,
      mounted,
      created:      !!wc,
      unreadCount:  meta.unreadCount,
      loading:      typeof wc?.isLoading === 'function' ? !!wc.isLoading() : meta.loading,
      bounds:       mounted ? getEffectiveBounds() : {x: 0, y: 0, width: 0, height: 0},
      canGoBack:    nav.canGoBack,
      canGoForward: nav.canGoForward
    };
  }

  function getState() {
    return {
      activeMode,
      overlayVisible,
      bounds: getEffectiveBounds(),
      views:  {
        telegram: buildViewSummary('telegram'),
        x:        buildViewSummary('x'),
        whatsapp: buildViewSummary('whatsapp')
      }
    };
  }

  function listViews() {
    return MULTIMODAL_MODES.map((mode) => buildViewSummary(mode));
  }

  function emitStateChange() {
    if(destroyed || !mainWindow || mainWindow.isDestroyed?.()) {
      return;
    }

    mainWindow.webContents?.send?.(MULTIMODAL_CHANNELS.stateChanged, getState());
  }

  function syncViewLayout() {
    if(destroyed || !mainWindow || mainWindow.isDestroyed?.()) {
      return;
    }

    const contentView = mainWindow.contentView;
    const effectiveBounds = getEffectiveBounds();

    for(const mode of Object.keys(EXTERNAL_SERVICE_CONFIG)) {
      const view = views.get(mode);
      if(!view || view.webContents?.isDestroyed?.()) {
        mountedViews.delete(mode);
        continue;
      }

      const shouldMount = activeMode === mode && !overlayVisible;

      if(shouldMount) {
        if(!mountedViews.has(mode)) {
          contentView?.addChildView?.(view);
          mountedViews.add(mode);
        }
        view.setVisible?.(true);
        view.setBounds?.(effectiveBounds);
      } else {
        if(mountedViews.has(mode)) {
          contentView?.removeChildView?.(view);
          mountedViews.delete(mode);
        }
        view.setVisible?.(false);
      }
    }
  }

  function buildContextMenuTemplate(mode, webContents, params) {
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
        source: mode,
        target,
        text:   selectionText,
        url:    linkURL || pageURL,
        srcURL: srcURL || undefined,
        title:  webContents.getTitle?.() || EXTERNAL_SERVICE_CONFIG[mode].title,
        kind:   srcURL && mediaType === 'image' ? 'media' : undefined,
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

    if(mode === 'x') {
      template.push({
        label: 'Share to WhatsApp',
        click: () => emitBridgeShare('whatsapp')
      });
    } else if(mode === 'whatsapp') {
      template.push({
        label: 'Share to X',
        click: () => emitBridgeShare('x')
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

  function ensureView(mode) {
    if(!isExternalMode(mode)) {
      throw new Error(`Unsupported external view mode: ${mode}`);
    }

    const existing = views.get(mode);
    if(existing && !existing.webContents?.isDestroyed?.()) {
      return existing;
    }

    const config = EXTERNAL_SERVICE_CONFIG[mode];
    const ses = session?.fromPartition?.(config.partition);

    if(ses && !configuredPartitions.has(config.partition)) {
      configureServiceSession(ses, cleanUserAgent, {mode, desktopCapturer});
      configuredPartitions.add(config.partition);
    }

    const view = new WebContentsView({
      webPreferences: {
        partition:                   config.partition,
        preload:                     servicePreloadPath,
        contextIsolation:            true,
        sandbox:                     true,
        nodeIntegration:             false,
        webSecurity:                 true,
        allowRunningInsecureContent: false,
        backgroundThrottling:        false,
        devTools:                    !!isDev
      }
    });

    const wc = view.webContents;
    if(cleanUserAgent && typeof wc.setUserAgent === 'function') {
      wc.setUserAgent(cleanUserAgent);
    }
    if(typeof wc.setAudioMuted === 'function') {
      wc.setAudioMuted(false);
    }

    attachConsoleCapture(mode, wc);

    wc.setWindowOpenHandler?.(({url}) => {
      if(isAllowedServiceUrl(mode, url)) {
        wc.loadURL(url).catch(() => {});
      } else {
        openExternal?.(url);
      }

      return {action: 'deny'};
    });

    wc.on?.('will-navigate', (event, url) => {
      if(isAllowedServiceUrl(mode, url)) {
        return;
      }

      event.preventDefault();
      openExternal?.(url);
    });

    wc.on?.('context-menu', (_event, params) => {
      if(!Menu || typeof Menu.buildFromTemplate !== 'function') {
        return;
      }

      const menu = Menu.buildFromTemplate(buildContextMenuTemplate(mode, wc, params));
      menu.popup?.({window: mainWindow});
    });

    wc.on?.('did-start-loading', () => {
      viewMeta[mode].loading = true;
      emitStateChange();
    });

    wc.on?.('did-stop-loading', () => {
      viewMeta[mode].loading = false;
      viewMeta[mode].url = wc.getURL?.() || viewMeta[mode].url;
      viewMeta[mode].title = wc.getTitle?.() || viewMeta[mode].title;
      emitStateChange();
    });

    wc.on?.('did-navigate', (_event, url) => {
      viewMeta[mode].url = url;
      emitStateChange();
    });

    wc.on?.('did-navigate-in-page', (_event, url) => {
      viewMeta[mode].url = url;
      emitStateChange();
    });

    wc.on?.('page-title-updated', (_event, title) => {
      viewMeta[mode].title = title;
      emitStateChange();
    });

    views.set(mode, view);
    view.setVisible?.(false);

    if(typeof wc.loadURL === 'function') {
      Promise.resolve(wc.loadURL(config.url, cleanUserAgent ? {userAgent: cleanUserAgent} : undefined)).catch((error) => {
        console.warn(`Failed to load ${mode} view (${config.url}):`, error);
      });
    }

    return view;
  }

  function findModeBySender(sender) {
    if(!sender) {
      return null;
    }

    for(const [mode, view] of views.entries()) {
      if(view.webContents === sender) {
        return mode;
      }
    }

    return null;
  }

  function getWebContents(target = 'telegram', {createIfMissing = true} = {}) {
    if(target === 'telegram' || target === 'main') {
      if(!mainWindow || mainWindow.isDestroyed?.()) {
        throw new Error('Main window is not available');
      }
      return mainWindow.webContents;
    }

    if(!isExternalMode(target)) {
      throw new Error(`Unsupported target view: ${target}`);
    }

    const view = createIfMissing ? ensureView(target) : views.get(target);
    if(!view || view.webContents?.isDestroyed?.()) {
      return null;
    }

    return view.webContents;
  }

  async function switchMode(mode) {
    if(!isValidMode(mode)) {
      throw new Error(`Unsupported mode: ${mode}`);
    }

    if(isExternalMode(mode)) {
      ensureView(mode);
    }

    activeMode = mode;
    syncViewLayout();
    emitStateChange();

    return getState();
  }

  function setBounds(rect) {
    bounds = clampBounds(rect);
    syncViewLayout();
    return bounds;
  }

  function setOverlayVisible(visible) {
    const next = !!visible;
    if(overlayVisible !== next) {
      overlayVisible = next;
      syncViewLayout();
      emitStateChange();
    }
    return getState();
  }

  async function navigate(target, url) {
    if(typeof url !== 'string' || !url.trim()) {
      throw new Error('Navigation URL must be a non-empty string');
    }

    let parsed;
    try {
      parsed = new URL(url);
    } catch(error) {
      throw new Error(`Invalid navigation URL: ${url}`);
    }

    if(parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
    }

    const wc = getWebContents(target, {createIfMissing: true});
    await wc.loadURL(parsed.toString());
    emitStateChange();

    return buildViewSummary(target === 'main' ? 'telegram' : target);
  }

  function reload(target = 'telegram', options = {}) {
    const wc = getWebContents(target, {createIfMissing: true});
    if(options?.ignoreCache && typeof wc.reloadIgnoringCache === 'function') {
      wc.reloadIgnoringCache();
    } else {
      wc.reload?.();
    }

    return buildViewSummary(target === 'main' ? 'telegram' : target);
  }

  function goBack(target = 'telegram') {
    const wc = getWebContents(target, {createIfMissing: false});
    if(!wc) {
      return buildViewSummary(target);
    }

    if(wc.navigationHistory?.canGoBack?.()) {
      wc.navigationHistory.goBack();
    } else if(wc.canGoBack?.()) {
      wc.goBack();
    }

    return buildViewSummary(target === 'main' ? 'telegram' : target);
  }

  function goForward(target = 'telegram') {
    const wc = getWebContents(target, {createIfMissing: false});
    if(!wc) {
      return buildViewSummary(target);
    }

    if(wc.navigationHistory?.canGoForward?.()) {
      wc.navigationHistory.goForward();
    } else if(wc.canGoForward?.()) {
      wc.goForward();
    }

    return buildViewSummary(target === 'main' ? 'telegram' : target);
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
    const wc = getWebContents(target, {createIfMissing: true});
    wc.openDevTools?.({mode: options?.mode || 'detach'});
    return {target: target === 'main' ? 'telegram' : target, opened: true};
  }

  async function injectScript(target, code) {
    if(typeof code !== 'string' || !code.trim()) {
      throw new Error('Script code must be a non-empty string');
    }

    const wc = getWebContents(target, {createIfMissing: true});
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

  async function deliverShareToView(mode, item, {timeoutMs = 5000} = {}) {
    if(!isExternalMode(mode)) {
      throw new Error(`Cannot deliver service share to mode: ${mode}`);
    }

    const view = ensureView(mode);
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

    const normalizedTarget = target === 'main' ? 'telegram' : target;
    if(!isValidMode(normalizedTarget)) {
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

  // Attach console capture to primary Telegram webContents
  if(mainWindow?.webContents) {
    attachConsoleCapture('telegram', mainWindow.webContents);
  }

  // Service preload internal listeners
  const onServiceBadge = (event, payload) => {
    const mode = findModeBySender(event?.sender);
    if(!mode) {
      return;
    }

    const unreadCount = Math.max(0, Number.parseInt(payload?.unreadCount, 10) || 0);
    viewMeta[mode].unreadCount = unreadCount;
    if(typeof payload?.title === 'string' && payload.title) {
      viewMeta[mode].title = payload.title;
    }
    emitStateChange();
  };

  const onServiceShare = (event, payload) => {
    const mode = findModeBySender(event?.sender);
    if(!mode || typeof shareHandler !== 'function') {
      return;
    }

    Promise.resolve(shareHandler({
      ...payload,
      source: mode,
      target: payload?.target || 'telegram'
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
    bindHandle(MULTIMODAL_CHANNELS.setBounds, (_event, rect) => setBounds(rect));
    bindHandle(MULTIMODAL_CHANNELS.setOverlayVisible, (_event, visible) => setOverlayVisible(visible));
    bindHandle(MULTIMODAL_CHANNELS.navigate, (_event, payload) => navigate(payload?.target || activeMode, payload?.url));
    bindHandle(MULTIMODAL_CHANNELS.reload, (_event, payload) => reload(payload?.target || activeMode, payload));
    bindHandle(MULTIMODAL_CHANNELS.goBack, (_event, target) => goBack(target || activeMode));
    bindHandle(MULTIMODAL_CHANNELS.goForward, (_event, target) => goForward(target || activeMode));
    bindHandle(MULTIMODAL_CHANNELS.openExternalView, (_event, target) => openExternalView(target || activeMode));

    ipcMain.on(SERVICE_INTERNAL_CHANNELS.badge, onServiceBadge);
    ipcMain.on(SERVICE_INTERNAL_CHANNELS.share, onServiceShare);
    ipcMain.on(SERVICE_INTERNAL_CHANNELS.receiveShareResult, onServiceReceiveShareResult);
    registeredHandlers.push(
      ['on', SERVICE_INTERNAL_CHANNELS.badge, onServiceBadge],
      ['on', SERVICE_INTERNAL_CHANNELS.share, onServiceShare],
      ['on', SERVICE_INTERNAL_CHANNELS.receiveShareResult, onServiceReceiveShareResult]
    );
  }

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;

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

    const contentView = !mainWindow?.isDestroyed?.() ? mainWindow.contentView : null;
    for(const [mode, view] of views.entries()) {
      if(mountedViews.has(mode)) {
        try {
          contentView?.removeChildView?.(view);
        } catch(error) {}
        mountedViews.delete(mode);
      }

      try {
        if(view.webContents && !view.webContents.isDestroyed?.()) {
          view.webContents.close?.({waitForBeforeUnload: false});
        }
      } catch(error) {}
    }

    views.clear();
  }

  registerIpc();

  return {
    cleanUserAgent,
    deliverShareToView,
    destroy,
    ensureView,
    getConsoleLogs,
    getState,
    getWebContents,
    goBack,
    goForward,
    injectScript,
    listViews,
    navigate,
    openDevTools,
    openExternalView,
    reload,
    setBounds,
    setOverlayVisible,
    setShareHandler,
    switchMode
  };
}

module.exports = {
  ALLOWED_SERVICE_PERMISSIONS,
  clampBounds,
  computeCleanUserAgent,
  createMultimodalShell,
  EXTERNAL_SERVICE_CONFIG,
  isAllowedServiceUrl,
  isExternalMode,
  isValidMode,
  MAX_CONSOLE_ENTRIES,
  MULTIMODAL_CHANNELS,
  MULTIMODAL_MODES,
  SERVICE_INTERNAL_CHANNELS
};
