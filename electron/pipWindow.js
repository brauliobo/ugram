const APP_TITLE = 'Ugram';
const VIDEO_PIP_FRAME_NAME = 'ugram-video-pip';
const CLIENT_PIP_FRAME_NAME = 'ugram-client-pip';

const PIP_CHANNELS = {
  focusMain: 'ugram-pip-focus-main'
};

const PIP_SIZE_CONFIG = {
  video: {
    defaultWidth:  480,
    defaultHeight: 270,
    minWidth:      260,
    minHeight:     150,
    maxWidth:      960,
    maxHeight:     720
  },
  client: {
    defaultWidth:  430,
    defaultHeight: 760,
    minWidth:      320,
    minHeight:     420,
    maxWidth:      720,
    maxHeight:     1080
  }
};

const LOCALHOST_TITLE_RE = /^(?:about:blank|ugram:\/\/.*|(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(?::\d+)?(?:\/.*)?)$/i;
const LEGACY_TELEGRAM_TITLE_RE = /^telegram(?:\s+web(?:\s+[akz])?)?$/i;

function isLocalhostTitle(title) {
  if(typeof title !== 'string') {
    return true;
  }
  const trimmed = title.trim();
  if(!trimmed) {
    return true;
  }
  return LOCALHOST_TITLE_RE.test(trimmed);
}

function sanitizeAppTitle(title, fallback = APP_TITLE) {
  if(isLocalhostTitle(title)) {
    return fallback;
  }
  const trimmed = title.trim();
  if(LEGACY_TELEGRAM_TITLE_RE.test(trimmed)) {
    return APP_TITLE;
  }
  return trimmed;
}

function parseTelegramNotificationCount(title) {
  if(typeof title !== 'string') {
    return 0;
  }
  const trimmed = title.trim();
  if(!trimmed) {
    return 0;
  }
  const parenMatch = trimmed.match(/^[(\[](\d+)\+?[)\]]/);
  if(parenMatch) {
    const parsed = Number.parseInt(parenMatch[1], 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }
  const notifMatch = trimmed.match(/^(\d+)\s+notifications?\b/i);
  if(notifMatch) {
    const parsed = Number.parseInt(notifMatch[1], 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }
  return 0;
}

function formatWindowTitle({totalUnread = 0} = {}) {
  const count = Math.max(0, Number(totalUnread) || 0);
  if(count > 0) {
    return `(${count}) ${APP_TITLE}`;
  }
  return APP_TITLE;
}

function isAllowedPipUrl(url) {
  if(!url) {
    return true;
  }
  return typeof url === 'string' && url.trim().toLowerCase() === 'about:blank';
}

function isPipWindowOpenRequest(details) {
  if(!details || typeof details !== 'object') {
    return null;
  }
  if(!isAllowedPipUrl(details.url)) {
    return null;
  }
  if(details.frameName === VIDEO_PIP_FRAME_NAME) {
    return 'video';
  }
  if(details.frameName === CLIENT_PIP_FRAME_NAME) {
    return 'client';
  }
  return null;
}

function clampDimension(value, fallback, min, max) {
  const numeric = Number(value);
  if(!Number.isFinite(numeric) || numeric <= 0) {
    return fallback;
  }
  return Math.max(min, Math.min(max, Math.round(numeric)));
}

function parsePipFeatures(features, kind = 'video') {
  const limits = PIP_SIZE_CONFIG[kind] || PIP_SIZE_CONFIG.video;
  let rawWidth = limits.defaultWidth;
  let rawHeight = limits.defaultHeight;

  if(typeof features === 'string' && features.trim()) {
    for(const part of features.split(',')) {
      const [rawKey, rawVal] = part.split('=');
      if(!rawKey || rawVal === undefined) {
        continue;
      }
      const key = rawKey.trim().toLowerCase();
      const val = Number.parseInt(rawVal.trim(), 10);
      if(key === 'width') {
        rawWidth = val;
      } else if(key === 'height') {
        rawHeight = val;
      }
    }
  }

  return {
    width:     clampDimension(rawWidth, limits.defaultWidth, limits.minWidth, limits.maxWidth),
    height:    clampDimension(rawHeight, limits.defaultHeight, limits.minHeight, limits.maxHeight),
    minWidth:  limits.minWidth,
    minHeight: limits.minHeight
  };
}

function getPipBrowserWindowOptions({kind = 'video', features = '', isDev = false, iconPath = null} = {}) {
  const {width, height, minWidth, minHeight} = parsePipFeatures(features, kind);
  const options = {
    width,
    height,
    minWidth,
    minHeight,
    frame:           false,
    alwaysOnTop:     true,
    title:           APP_TITLE,
    backgroundColor: kind === 'video' ? '#000000' : '#181818',
    autoHideMenuBar: true,
    resizable:       true,
    maximizable:     kind === 'client',
    fullscreenable:  false,
    webPreferences:  {
      devTools:             !!isDev,
      backgroundThrottling: false
    }
  };

  if(iconPath) {
    options.icon = iconPath;
  }

  return options;
}

function guardWindowTitle(win, getFallbackTitle = () => APP_TITLE) {
  if(!win || typeof win.on !== 'function') {
    return () => {};
  }

  const onPageTitleUpdated = (event, title) => {
    const fallback = typeof getFallbackTitle === 'function' ? getFallbackTitle() : APP_TITLE;
    const sanitized = sanitizeAppTitle(title, fallback);
    if(sanitized !== title) {
      event?.preventDefault?.();
      win.setTitle?.(sanitized);
    }
  };

  win.on('page-title-updated', onPageTitleUpdated);
  return () => {
    win.removeListener?.('page-title-updated', onPageTitleUpdated);
  };
}

function configurePipChildWindow(childWindow) {
  if(!childWindow) {
    return;
  }

  childWindow.setMenuBarVisibility?.(false);
  childWindow.setAlwaysOnTop?.(true, 'floating');
  childWindow.setVisibleOnAllWorkspaces?.(true, {visibleOnFullScreen: true});
  childWindow.setTitle?.(APP_TITLE);
  guardWindowTitle(childWindow, () => APP_TITLE);

  const wc = childWindow.webContents;
  if(wc) {
    wc.setZoomLevel?.(0);
    wc.setZoomFactor?.(1);
    wc.setVisualZoomLevelLimits?.(1, 1)?.catch?.(() => {});
    wc.setWindowOpenHandler?.(() => ({action: 'deny'}));
    wc.on?.('will-navigate', (event, url) => {
      if(!isAllowedPipUrl(url)) {
        event?.preventDefault?.();
      }
    });
  }
}

function attachPipWindowSupport({webContents, isDev = false, iconPath = null, openExternal = null} = {}) {
  if(!webContents) {
    return {closeAll: () => {}, getOpenWindows: () => []};
  }

  const pipWindows = new Set();

  webContents.setWindowOpenHandler?.((details) => {
    const kind = isPipWindowOpenRequest(details);
    if(kind) {
      return {
        action:                       'allow',
        overrideBrowserWindowOptions: getPipBrowserWindowOptions({
          kind,
          features: details?.features,
          isDev,
          iconPath
        })
      };
    }

    if(details?.url) {
      openExternal?.(details.url);
    }
    return {action: 'deny'};
  });

  const onDidCreateWindow = (childWindow, details) => {
    const kind = isPipWindowOpenRequest(details);
    if(!kind || !childWindow) {
      return;
    }

    configurePipChildWindow(childWindow);
    pipWindows.add(childWindow);
    childWindow.once?.('closed', () => {
      pipWindows.delete(childWindow);
    });
  };

  webContents.on?.('did-create-window', onDidCreateWindow);

  const closeAll = () => {
    for(const win of Array.from(pipWindows)) {
      pipWindows.delete(win);
      try {
        if(!win.isDestroyed?.()) {
          win.close?.();
        }
      } catch(error) {}
    }
  };

  webContents.once?.('destroyed', closeAll);

  return {
    closeAll,
    getOpenWindows: () => Array.from(pipWindows)
  };
}

function registerPipIpc(ipcMain, getMainWindow) {
  if(!ipcMain || typeof ipcMain.on !== 'function') {
    return () => {};
  }

  const onFocusMain = () => {
    const mainWindow = typeof getMainWindow === 'function' ? getMainWindow() : null;
    if(!mainWindow || mainWindow.isDestroyed?.()) {
      return;
    }
    if(mainWindow.isMinimized?.()) {
      mainWindow.restore?.();
    }
    if(!mainWindow.isVisible?.()) {
      mainWindow.show?.();
    }
    mainWindow.focus?.();
  };

  ipcMain.on(PIP_CHANNELS.focusMain, onFocusMain);
  return () => {
    ipcMain.removeListener?.(PIP_CHANNELS.focusMain, onFocusMain);
  };
}

module.exports = {
  APP_TITLE,
  attachPipWindowSupport,
  CLIENT_PIP_FRAME_NAME,
  configurePipChildWindow,
  formatWindowTitle,
  getPipBrowserWindowOptions,
  guardWindowTitle,
  isAllowedPipUrl,
  isLocalhostTitle,
  isPipWindowOpenRequest,
  parsePipFeatures,
  parseTelegramNotificationCount,
  PIP_CHANNELS,
  registerPipIpc,
  sanitizeAppTitle,
  VIDEO_PIP_FRAME_NAME
};
