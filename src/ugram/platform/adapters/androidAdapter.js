import {PLATFORM_IDS, createPlatformHost, isSafeHostObject} from '../contract';
import {saveFileInBrowser} from './webAdapter';

function readRawAndroidBridge(win) {
  if(!win || typeof win !== 'object') {
    return null;
  }
  const primary = win.__ugramAndroidBridge;
  if(isSafeHostObject(primary) && typeof primary.openExternal === 'function') {
    return {bridge: primary, isShim: false};
  }
  const shim = win.ugramAndroid;
  if(isSafeHostObject(shim) && typeof shim.openExternal === 'function') {
    return {bridge: shim, isShim: true};
  }
  return null;
}

function safeJsonParse(raw, fallback) {
  if(typeof raw !== 'string' || !raw.trim()) {
    return fallback;
  }
  try {
    return JSON.parse(raw);
  } catch(_err) {
    return fallback;
  }
}

function createWindowEventSubscription(win, eventName, listener) {
  if(typeof listener !== 'function' || typeof win?.addEventListener !== 'function') {
    return () => {};
  }
  const handler = (event) => listener(event?.detail);
  win.addEventListener(eventName, handler);
  return () => {
    win.removeEventListener?.(eventName, handler);
  };
}

export function isAndroidHost(win = typeof window !== 'undefined' ? window : undefined) {
  return Boolean(readRawAndroidBridge(win));
}

export function createAndroidAdapter(win = typeof window !== 'undefined' ? window : undefined) {
  const detected = readRawAndroidBridge(win);
  if(!detected) {
    return null;
  }
  const {bridge: raw, isShim} = detected;

  const hasAndroidFileApi = typeof raw.openSavedFile === 'function' ||
    typeof raw.hasSavedFile === 'function' ||
    typeof raw.shareFileToSystem === 'function';

  const saveToDownloads = async({blob, data, fileName = 'file', mimeType = '', fileKey = '', exportPublic = false} = {}) => {
    const payload = blob instanceof Blob
      ? blob
      : (data ? new Blob([data], {type: mimeType || 'application/octet-stream'}) : null);
    if(!payload) {
      return {ok: false, error: 'NO_DATA'};
    }
    const key = String(fileKey || fileName || `file_${Date.now()}`);
    const origin = win?.location?.origin || '';
    const uploadUrl = `${origin}/__android_file?key=${encodeURIComponent(key)}&name=${encodeURIComponent(fileName)}&mime=${encodeURIComponent(mimeType)}`;
    const res = await fetch(uploadUrl, {
      method: 'POST',
      body: payload
    });
    if(!res || !res.ok) {
      return {ok: false, error: `HTTP_${res?.status || 0}`};
    }
    const saved = await res.json();
    if(exportPublic && saved?.ok && typeof raw.saveFileToPublicStorage === 'function') {
      raw.saveFileToPublicStorage(saved.fileKey || key, mimeType || '');
    }
    return saved;
  };

  const downloads = hasAndroidFileApi ? Object.freeze({
    hasFile: (fileKey) => Boolean(typeof raw.hasSavedFile === 'function' && raw.hasSavedFile(String(fileKey || ''))),
    getFilePath: (fileKey) => (typeof raw.getSavedFilePath === 'function' ? String(raw.getSavedFilePath(String(fileKey || '')) || '') : ''),
    saveToDownloads,
    openFile: (fileKeyOrPath, mimeType = '') => Promise.resolve({
      ok: Boolean(typeof raw.openSavedFile === 'function' && raw.openSavedFile(String(fileKeyOrPath || ''), String(mimeType || '')))
    }),
    saveToPublicStorage: (fileKeyOrPath, mimeType = '') => Promise.resolve({
      ok: Boolean(typeof raw.saveFileToPublicStorage === 'function' && raw.saveFileToPublicStorage(String(fileKeyOrPath || ''), String(mimeType || '')))
    }),
    shareFile: ({fileKeyOrPath = '', mimeType = '', text = '', title = ''} = {}) => Promise.resolve({
      ok: Boolean(typeof raw.shareFileToSystem === 'function' && raw.shareFileToSystem(String(fileKeyOrPath), String(mimeType), String(text), String(title)))
    }),
    shareFiles: ({fileKeys = [], mimeType = '', text = ''} = {}) => Promise.resolve({
      ok: Boolean(typeof raw.shareFilesToSystem === 'function' && raw.shareFilesToSystem(JSON.stringify(fileKeys), String(mimeType), String(text)))
    })
  }) : null;

  const shell = {
    openExternal: (url) => raw.openExternal(String(url || '')),
    setContentProtection: typeof raw.setContentProtection === 'function'
      ? (enabled) => raw.setContentProtection(Boolean(enabled))
      : null,
    share: typeof raw.shareToSystem === 'function'
      ? ({title = '', text = '', url = ''} = {}) => raw.shareToSystem(String(title), String(text), String(url))
      : (typeof raw.share === 'function'
        ? ({title = '', text = '', url = ''} = {}) => raw.share(String(title), String(text), String(url))
        : null),
    haptic: typeof raw.hapticFeedback === 'function'
      ? (style = 'light') => raw.hapticFeedback(String(style))
      : (typeof raw.haptic === 'function'
        ? (style = 'light') => raw.haptic(String(style))
        : null),
    toast: typeof raw.showToast === 'function'
      ? (msg) => raw.showToast(String(msg || ''))
      : (typeof raw.toast === 'function'
        ? (msg) => raw.toast(String(msg || ''))
        : null),
    copyText: typeof raw.copyToClipboard === 'function'
      ? (text) => raw.copyToClipboard(String(text || ''))
      : (typeof raw.copy === 'function'
        ? (text) => raw.copy(String(text || ''))
        : null),
    readText: typeof raw.readClipboard === 'function'
      ? () => String(raw.readClipboard() || '')
      : null,
    saveFile: typeof raw.saveFile === 'function'
      ? (options) => raw.saveFile(options)
      : (downloads
        ? (options) => saveToDownloads(options)
        : (options) => saveFileInBrowser(options, win))
  };

  const hasBridge = typeof raw.shareToWorkspace === 'function' ||
    typeof raw.getBridgeHistoryJson === 'function';

  const shareToWorkspace = (payload = {}) => {
    const target = String(payload.target || 'telegram');
    if(isShim) {
      raw.shareToWorkspace?.(target, payload);
    } else {
      raw.shareToWorkspace?.(
        target,
        String(payload.text || ''),
        String(payload.url || ''),
        String(payload.title || ''),
        String(payload.source || 'telegram')
      );
    }
    return Promise.resolve({ok: true, item: payload});
  };

  const getHistory = (options) => {
    const parsed = safeJsonParse(raw.getBridgeHistoryJson?.(), []);
    const items = Array.isArray(parsed)
      ? parsed
      : (Array.isArray(parsed?.items) ? parsed.items : []);
    const limit = typeof options === 'number' ? options : options?.limit;
    if(typeof limit === 'number' && limit > 0) {
      return Promise.resolve(items.slice(0, limit));
    }
    return Promise.resolve(items);
  };

  const bridge = hasBridge ? Object.freeze({
    share: shareToWorkspace,
    getHistory,
    clearHistory: () => {
      raw.clearBridgeHistory?.();
      return Promise.resolve({ok: true});
    },
    deliver: async(payloadOrId, target, opts = {}) => {
      if(payloadOrId && typeof payloadOrId === 'object') {
        return shareToWorkspace({
          ...payloadOrId,
          ...(target ? {target} : {}),
          ...opts
        });
      }
      const items = await getHistory();
      const matched = items.find((item) => item && item.id === payloadOrId);
      if(!matched) {
        return {ok: false, error: 'NOT_FOUND'};
      }
      return shareToWorkspace({
        ...matched,
        ...(target ? {target} : {}),
        ...opts
      });
    },
    onIncoming: (listener) => createWindowEventSubscription(win, 'ugram:android:bridge-incoming', listener),
    onUpdate: (listener) => createWindowEventSubscription(win, 'ugram:android:bridge-update', listener)
  }) : null;

  const hasAutomation = typeof raw.getAutomationStateJson === 'function' ||
    typeof raw.setAutomationMasterEnabled === 'function' ||
    typeof raw.toggleAutomationRule === 'function' ||
    typeof raw.reportAutomationEvent === 'function';

  const automation = hasAutomation ? Object.freeze({
    getState: () => Promise.resolve(
      safeJsonParse(raw.getAutomationStateJson?.(), {
        masterEnabled: false,
        rules: [],
        runs: []
      })
    ),
    setMasterEnabled: typeof raw.setAutomationMasterEnabled === 'function'
      ? (enabled) => {
        raw.setAutomationMasterEnabled(Boolean(enabled));
        return Promise.resolve({ok: true, masterEnabled: Boolean(enabled)});
      }
      : null,
    toggleRule: typeof raw.toggleAutomationRule === 'function'
      ? (ruleId, enabled) => {
        raw.toggleAutomationRule(String(ruleId || ''), Boolean(enabled));
        return Promise.resolve({ok: true, ruleId: String(ruleId || ''), enabled: Boolean(enabled)});
      }
      : null,
    reportEvent: typeof raw.reportAutomationEvent === 'function'
      ? (payload) => {
        const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload || {});
        raw.reportAutomationEvent(serialized);
        return Promise.resolve({ok: true});
      }
      : null
  }) : null;

  const pip = Object.freeze({
    supported: true,
    focusMainWindow: () => {},
    enterNativePip: () => {
      if(typeof raw.enterPipMode === 'function') {
        return raw.enterPipMode();
      }
      if(typeof raw.enterPip === 'function') {
        return raw.enterPip();
      }
      return undefined;
    },
    setVideoPlaying: (playing) => raw.setVideoPlaying?.(Boolean(playing))
  });

  const locale = Object.freeze({
    getSystemFormatting: () => {
      const rawLocale = typeof raw.getSystemLocale === 'function' ? raw.getSystemLocale() : null;
      const is24Hour = typeof raw.is24HourFormat === 'function' ? raw.is24HourFormat() : null;
      return {
        locale: typeof rawLocale === 'string' && rawLocale ? rawLocale : null,
        hourCycle: typeof is24Hour === 'boolean' ? (is24Hour ? 'h23' : 'h12') : null,
        platform: 'android',
        source: rawLocale || typeof is24Hour === 'boolean' ? 'android:bridge' : 'intl:android'
      };
    }
  });

  return createPlatformHost({
    id: PLATFORM_IDS.ANDROID,
    os: 'android',
    isNative: true,
    isDesktop: false,
    isMobile: true,
    shell,
    downloads,
    bridge,
    automation,
    pip,
    locale,
    raw
  });
}
