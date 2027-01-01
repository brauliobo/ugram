const {createBaseWebPreferences, isWindowUsable} = require('./multimodalConstants');
const {APP_TITLE, guardWindowTitle, sanitizeAppTitle} = require('./pipWindow');

const POPOUT_CHANNELS = Object.freeze({
  openChat:  'ugram-popout-open-chat',
  openMedia: 'ugram-popout-open-media',
  closeAll:  'ugram-popout-close-all',
  list:      'ugram-popout-list'
});

const POPOUT_WINDOW_CONFIG = Object.freeze({
  chat: Object.freeze({
    width:           720,
    height:          820,
    minWidth:        420,
    minHeight:       520,
    backgroundColor: '#181818'
  }),
  media: Object.freeze({
    width:           960,
    height:          720,
    minWidth:        520,
    minHeight:       400,
    backgroundColor: '#000000'
  })
});

function normalizePeerId(peerId) {
  if(typeof peerId === 'number') {
    if(!Number.isFinite(peerId) || peerId === 0) {
      return '';
    }
    return String(Math.trunc(peerId));
  }
  if(typeof peerId === 'string') {
    const trimmed = peerId.trim();
    if(!trimmed || trimmed === '0') {
      return '';
    }
    return trimmed;
  }
  return '';
}

function normalizePositiveId(value) {
  if(value === undefined || value === null || value === '') {
    return '';
  }
  const numeric = Number(value);
  if(!Number.isFinite(numeric) || numeric <= 0) {
    return '';
  }
  return String(Math.trunc(numeric));
}

function makeChatPopoutKey({peerId, threadId} = {}) {
  const normalizedPeer = normalizePeerId(peerId);
  if(!normalizedPeer) {
    return '';
  }
  const normalizedThread = normalizePositiveId(threadId) || '0';
  return `chat:${normalizedPeer}:${normalizedThread}`;
}

function makeMediaPopoutKey({peerId, mid} = {}) {
  const normalizedPeer = normalizePeerId(peerId);
  const normalizedMid = normalizePositiveId(mid);
  if(!normalizedPeer || !normalizedMid) {
    return '';
  }
  return `media:${normalizedPeer}:${normalizedMid}`;
}

function stripHash(urlString) {
  const hashIndex = urlString.indexOf('#');
  return hashIndex >= 0 ? urlString.slice(0, hashIndex) : urlString;
}

function buildChatPopoutUrl(appUrl, {peerId, threadId} = {}) {
  const baseUrl = typeof appUrl === 'string' ? stripHash(appUrl.trim()) : '';
  const normalizedPeer = normalizePeerId(peerId);
  if(!baseUrl || !normalizedPeer) {
    return '';
  }
  const normalizedThread = normalizePositiveId(threadId);
  const sep = baseUrl.includes('?') ? '&' : '?';
  const encodedPeer = encodeURIComponent(normalizedPeer);
  const threadPart = normalizedThread ? `&threadId=${encodeURIComponent(normalizedThread)}` : '';
  return `${baseUrl}${sep}ugramPopout=chat&peerId=${encodedPeer}${threadPart}#${encodedPeer}`;
}

function buildMediaPopoutUrl(appUrl, {peerId, mid} = {}) {
  const baseUrl = typeof appUrl === 'string' ? stripHash(appUrl.trim()) : '';
  const normalizedPeer = normalizePeerId(peerId);
  const normalizedMid = normalizePositiveId(mid);
  if(!baseUrl || !normalizedPeer || !normalizedMid) {
    return '';
  }
  const sep = baseUrl.includes('?') ? '&' : '?';
  const encodedPeer = encodeURIComponent(normalizedPeer);
  const encodedMid = encodeURIComponent(normalizedMid);
  return `${baseUrl}${sep}ugramPopout=media&peerId=${encodedPeer}&mid=${encodedMid}#${encodedPeer}`;
}

function resolveSession(sessionArg) {
  if(!sessionArg || typeof sessionArg !== 'object') {
    return null;
  }
  if(sessionArg.defaultSession && typeof sessionArg.defaultSession === 'object') {
    return sessionArg.defaultSession;
  }
  return sessionArg;
}

function isSameAppOrigin(targetUrl, appUrl) {
  try {
    return new URL(targetUrl).origin === new URL(appUrl).origin;
  } catch(_error) {
    return false;
  }
}

function getPopoutBrowserWindowOptions({
  kind = 'chat',
  title = APP_TITLE,
  preloadPath = null,
  isDev = false,
  iconPath = null,
  session = null
} = {}) {
  const preset = POPOUT_WINDOW_CONFIG[kind] || POPOUT_WINDOW_CONFIG.chat;
  const resolvedTitle = sanitizeAppTitle(title, APP_TITLE);
  const resolvedSession = resolveSession(session);
  const extraWebPreferences = {
    additionalArguments: ['--ugram-popout', `--ugram-popout-kind=${kind}`]
  };
  if(preloadPath) {
    extraWebPreferences.preload = preloadPath;
  }
  if(resolvedSession) {
    extraWebPreferences.session = resolvedSession;
  }

  const options = {
    width:           preset.width,
    height:          preset.height,
    minWidth:        preset.minWidth,
    minHeight:       preset.minHeight,
    title:           resolvedTitle,
    backgroundColor: preset.backgroundColor,
    autoHideMenuBar: true,
    resizable:       true,
    webPreferences:  createBaseWebPreferences(isDev, extraWebPreferences)
  };

  if(iconPath) {
    options.icon = iconPath;
  }

  return options;
}

function focusWindow(win) {
  if(!isWindowUsable(win)) {
    return false;
  }
  if(win.isMinimized?.()) {
    win.restore?.();
  }
  if(win.isVisible?.() === false) {
    win.show?.();
  }
  win.focus?.();
  return true;
}

function serializeOpenResult(result) {
  if(!result || typeof result !== 'object') {
    return {ok: false, error: 'UNKNOWN_ERROR'};
  }
  const {window: _win, ...serializable} = result;
  return serializable;
}

function createPopoutWindowsManager({
  BrowserWindow,
  ipcMain = null,
  getAppUrl,
  preloadPath = null,
  isDev = false,
  iconPath = null,
  session = null,
  openExternal = null
} = {}) {
  const windowsByKey = new Map();
  let destroyed = false;

  function resolveAppUrl() {
    const raw = typeof getAppUrl === 'function' ? getAppUrl() : getAppUrl;
    return typeof raw === 'string' ? raw.trim() : '';
  }

  function configurePopoutWindow(win, {key, appUrl, fallbackTitle}) {
    win.setMenuBarVisibility?.(false);
    win.setTitle?.(fallbackTitle);
    const disposeTitleGuard = guardWindowTitle(win, () => fallbackTitle);

    const wc = win.webContents;
    if(wc) {
      wc.setWindowOpenHandler?.((details) => {
        if(details?.url) {
          openExternal?.(details.url);
        }
        return {action: 'deny'};
      });
      wc.on?.('will-navigate', (event, targetUrl) => {
        if(isSameAppOrigin(targetUrl, appUrl)) {
          return;
        }
        event?.preventDefault?.();
        if(targetUrl) {
          openExternal?.(targetUrl);
        }
      });
    }

    win.once?.('closed', () => {
      disposeTitleGuard();
      if(windowsByKey.get(key)?.window === win) {
        windowsByKey.delete(key);
      }
    });

    return disposeTitleGuard;
  }

  function openOrFocus({kind, key, url, title, peerId, threadId, mid}) {
    if(destroyed) {
      return {ok: false, error: 'MANAGER_DESTROYED'};
    }
    if(typeof BrowserWindow !== 'function') {
      return {ok: false, error: 'MISSING_BROWSER_WINDOW'};
    }
    if(!key || !url) {
      return {ok: false, error: 'INVALID_PARAMS'};
    }

    const appUrl = resolveAppUrl();
    const resolvedTitle = sanitizeAppTitle(title, APP_TITLE);
    const existing = windowsByKey.get(key);

    if(existing) {
      if(isWindowUsable(existing.window)) {
        if(typeof title === 'string' && title.trim()) {
          existing.title = resolvedTitle;
          existing.window.setTitle?.(resolvedTitle);
        }
        focusWindow(existing.window);
        return {
          ok:     true,
          key,
          kind,
          reused: true,
          url:    existing.url,
          window: existing.window
        };
      }
      existing.disposeTitleGuard?.();
      windowsByKey.delete(key);
    }

    const options = getPopoutBrowserWindowOptions({
      kind,
      title: resolvedTitle,
      preloadPath,
      isDev,
      iconPath,
      session
    });

    const win = new BrowserWindow(options);
    const disposeTitleGuard = configurePopoutWindow(win, {
      key,
      appUrl,
      fallbackTitle: resolvedTitle
    });

    const entry = {
      key,
      kind,
      peerId,
      ...(threadId ? {threadId} : {}),
      ...(mid ? {mid} : {}),
      title: resolvedTitle,
      url,
      window: win,
      disposeTitleGuard
    };
    windowsByKey.set(key, entry);

    const loadResult = win.loadURL?.(url);
    if(loadResult && typeof loadResult.catch === 'function') {
      loadResult.catch((error) => {
        console.warn(`Failed to load popout window (${key}):`, error?.message || error);
      });
    }

    return {
      ok:     true,
      key,
      kind,
      reused: false,
      url,
      window: win
    };
  }

  // * build the popout from the opener's own page (keeps its path and account query) when it is the app
  function resolveOpenerUrl(openerUrl) {
    const appUrl = resolveAppUrl();
    if(!openerUrl || !isSameAppOrigin(openerUrl, appUrl)) {
      return appUrl;
    }
    const url = new URL(openerUrl);
    for(const param of ['ugramPopout', 'peerId', 'threadId', 'mid']) {
      url.searchParams.delete(param);
    }
    return url.toString();
  }

  function openChatPopout({peerId, threadId, title, openerUrl} = {}) {
    const appUrl = resolveOpenerUrl(openerUrl);
    const normalizedPeer = normalizePeerId(peerId);
    const normalizedThread = normalizePositiveId(threadId);
    const key = makeChatPopoutKey({peerId: normalizedPeer, threadId: normalizedThread});
    const url = buildChatPopoutUrl(appUrl, {peerId: normalizedPeer, threadId: normalizedThread});
    if(!appUrl) {
      return {ok: false, error: 'MISSING_APP_URL'};
    }
    return openOrFocus({
      kind:     'chat',
      key,
      url,
      title,
      peerId:   normalizedPeer,
      threadId: normalizedThread || undefined
    });
  }

  function openMediaPopout({peerId, mid, title, openerUrl} = {}) {
    const appUrl = resolveOpenerUrl(openerUrl);
    const normalizedPeer = normalizePeerId(peerId);
    const normalizedMid = normalizePositiveId(mid);
    const key = makeMediaPopoutKey({peerId: normalizedPeer, mid: normalizedMid});
    const url = buildMediaPopoutUrl(appUrl, {peerId: normalizedPeer, mid: normalizedMid});
    if(!appUrl) {
      return {ok: false, error: 'MISSING_APP_URL'};
    }
    return openOrFocus({
      kind:   'media',
      key,
      url,
      title,
      peerId: normalizedPeer,
      mid:    normalizedMid
    });
  }

  // * same-app URL (e.g. "Open in new tab") → another full app window instead of the system browser
  function openAppWindow({url, title} = {}) {
    const appUrl = resolveAppUrl();
    if(!appUrl || typeof url !== 'string' || !isSameAppOrigin(url, appUrl)) {
      return {ok: false, error: 'INVALID_PARAMS'};
    }
    return openOrFocus({kind: 'chat', key: `app:${url}`, url, title});
  }

  function getPopout(key) {
    const entry = windowsByKey.get(key);
    if(!entry) {
      return null;
    }
    if(!isWindowUsable(entry.window)) {
      entry.disposeTitleGuard?.();
      windowsByKey.delete(key);
      return null;
    }
    return entry.window;
  }

  function listPopouts() {
    const items = [];
    for(const [key, entry] of Array.from(windowsByKey.entries())) {
      if(!isWindowUsable(entry.window)) {
        entry.disposeTitleGuard?.();
        windowsByKey.delete(key);
        continue;
      }
      items.push({
        key,
        kind:   entry.kind,
        peerId: entry.peerId,
        ...(entry.threadId ? {threadId: entry.threadId} : {}),
        ...(entry.mid ? {mid: entry.mid} : {}),
        title:  entry.title,
        url:    entry.url
      });
    }
    return items;
  }

  function getOpenWindows() {
    const windows = [];
    for(const [key, entry] of Array.from(windowsByKey.entries())) {
      if(!isWindowUsable(entry.window)) {
        entry.disposeTitleGuard?.();
        windowsByKey.delete(key);
        continue;
      }
      windows.push(entry.window);
    }
    return windows;
  }

  function closePopout(key) {
    const entry = windowsByKey.get(key);
    if(!entry) {
      return false;
    }
    windowsByKey.delete(key);
    entry.disposeTitleGuard?.();
    try {
      if(isWindowUsable(entry.window)) {
        entry.window.close?.();
      }
    } catch(_error) {}
    return true;
  }

  function closeAll() {
    for(const [key, entry] of Array.from(windowsByKey.entries())) {
      windowsByKey.delete(key);
      entry.disposeTitleGuard?.();
      try {
        if(isWindowUsable(entry.window)) {
          entry.window.close?.();
        }
      } catch(_error) {}
    }
  }

  const registeredChannels = [];
  if(ipcMain && typeof ipcMain.handle === 'function') {
    const handlers = [
      [POPOUT_CHANNELS.openChat, (event, payload) => serializeOpenResult(openChatPopout({
        ...payload,
        openerUrl: event?.sender?.getURL?.()
      }))],
      [POPOUT_CHANNELS.openMedia, (event, payload) => serializeOpenResult(openMediaPopout({
        ...payload,
        openerUrl: event?.sender?.getURL?.()
      }))],
      [POPOUT_CHANNELS.closeAll, () => {
        closeAll();
        return {ok: true};
      }],
      [POPOUT_CHANNELS.list, () => listPopouts()]
    ];
    for(const [channel, handler] of handlers) {
      ipcMain.handle(channel, handler);
      registeredChannels.push(channel);
    }
  }

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;
    closeAll();
    if(ipcMain && typeof ipcMain.removeHandler === 'function') {
      for(const channel of registeredChannels) {
        ipcMain.removeHandler(channel);
      }
    }
    registeredChannels.length = 0;
  }

  return {
    closeAll,
    closePopout,
    destroy,
    getOpenWindows,
    getPopout,
    listPopouts,
    openChatPopout,
    openAppWindow,
    openMediaPopout
  };
}

module.exports = {createPopoutWindowsManager};
