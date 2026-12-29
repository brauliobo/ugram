const {
  getUsableWebContents,
  isAllowedServiceUrl,
  isWebContentsUsable
} = require('../multimodalConstants');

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
      } catch(_error) {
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

function disposeView(view, mounted, contentView) {
  if(!view) {
    return;
  }
  if(mounted) {
    try {
      contentView?.removeChildView?.(view);
    } catch(_error) {}
  }
  try {
    const wc = getUsableWebContents(view);
    wc?.close?.({waitForBeforeUnload: false});
  } catch(_error) {}
}

module.exports = {
  ALLOWED_SERVICE_PERMISSIONS,
  computeCleanUserAgent,
  configureDefaultSession,
  configureServiceSession,
  configureSessionPermissions,
  disposeView,
  getNavigationFlags,
  isTrustedOriginForMode,
  MAX_CONSOLE_ENTRIES,
  normalizeConsoleEntry,
  SERVICE_NOTIFICATION_HOOK_SCRIPT
};
