import {PLATFORM_IDS, createPlatformHost, isSafeHostObject} from '../contract';
import {saveFileInBrowser} from './webAdapter';

async function blobOrContentToUint8Array({blob, content, url, mimeType}) {
  if(blob instanceof Uint8Array) {
    return blob;
  }
  if(content instanceof Uint8Array) {
    return content;
  }
  let resolvedBlob = blob;
  if(!resolvedBlob && content !== undefined) {
    resolvedBlob = content instanceof Blob
      ? content
      : new Blob([content], {type: mimeType || 'application/octet-stream'});
  }
  if(!resolvedBlob && typeof url === 'string' && url && typeof fetch === 'function') {
    try {
      const response = await fetch(url);
      if(response?.ok) {
        resolvedBlob = await response.blob();
      }
    } catch(_err) {}
  }
  if(!resolvedBlob) {
    return null;
  }
  if(typeof resolvedBlob.arrayBuffer === 'function') {
    return new Uint8Array(await resolvedBlob.arrayBuffer());
  }
  if(typeof Response === 'function') {
    return new Uint8Array(await new Response(resolvedBlob).arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result));
    reader.onerror = () => reject(reader.error || new Error('Failed to read blob'));
    reader.readAsArrayBuffer(resolvedBlob);
  });
}

function readRawElectronHelpers(win) {
  if(!win || typeof win !== 'object') {
    return null;
  }
  const helpers = win.electronHelpers;
  return isSafeHostObject(helpers) ? helpers : null;
}

function hasValidWindowControls(controls) {
  if(!isSafeHostObject(controls)) {
    return false;
  }
  return typeof controls.close === 'function' ||
    typeof controls.minimize === 'function' ||
    typeof controls.toggleMaximize === 'function';
}

function hasValidMultimodal(mm) {
  if(!isSafeHostObject(mm)) {
    return false;
  }
  return (typeof mm.getState === 'function' && typeof mm.switchMode === 'function') ||
    typeof mm.focusWorkspace === 'function' ||
    typeof mm.switchMode === 'function' ||
    typeof mm.switchTelegramAccount === 'function' ||
    typeof mm.warmTelegramAccounts === 'function';
}

function hasValidBridge(bridge) {
  if(!isSafeHostObject(bridge)) {
    return false;
  }
  return typeof bridge.share === 'function' && typeof bridge.getHistory === 'function';
}

function hasValidAutomation(automation) {
  if(!isSafeHostObject(automation)) {
    return false;
  }
  return typeof automation.getState === 'function' && typeof automation.saveRule === 'function';
}

function hasValidPip(pip) {
  if(!isSafeHostObject(pip)) {
    return false;
  }
  return pip.supported === true || typeof pip.focusMainWindow === 'function';
}

function hasValidPrefs(prefs) {
  if(!isSafeHostObject(prefs)) {
    return false;
  }
  return typeof prefs.get === 'function' || typeof prefs.set === 'function';
}

function hasValidDownloads(downloads) {
  if(!isSafeHostObject(downloads)) {
    return false;
  }
  return typeof downloads.getDownloadsDir === 'function' ||
    typeof downloads.chooseDownloadsDir === 'function' ||
    typeof downloads.openFile === 'function' ||
    typeof downloads.showInFolder === 'function' ||
    typeof downloads.showItemInFolder === 'function' ||
    typeof downloads.openFolder === 'function' ||
    typeof downloads.saveFileAs === 'function' ||
    typeof downloads.saveToDownloads === 'function';
}

function hasValidSpellcheck(spellcheck) {
  if(!isSafeHostObject(spellcheck)) {
    return false;
  }
  return typeof spellcheck.getState === 'function' ||
    typeof spellcheck.getAvailableLanguages === 'function' ||
    typeof spellcheck.getLanguages === 'function' ||
    typeof spellcheck.setLanguages === 'function' ||
    typeof spellcheck.setEnabled === 'function';
}

function hasValidProxy(proxy) {
  if(!isSafeHostObject(proxy)) {
    return false;
  }
  return typeof proxy.getState === 'function' &&
    typeof proxy.setEnabled === 'function' &&
    typeof proxy.setActive === 'function' &&
    typeof proxy.saveProxy === 'function' &&
    typeof proxy.deleteProxy === 'function' &&
    typeof proxy.testProxy === 'function';
}

function hasValidPopout(popout) {
  if(!isSafeHostObject(popout)) {
    return false;
  }
  return typeof popout.openChat === 'function' ||
    typeof popout.openMedia === 'function' ||
    typeof popout.openChatPopout === 'function' ||
    typeof popout.openMediaPopout === 'function';
}

function hasValidMediaTranscode(mediaTranscode) {
  if(!isSafeHostObject(mediaTranscode)) {
    return false;
  }
  return typeof mediaTranscode.isAvailable === 'function' &&
    typeof mediaTranscode.createSession === 'function' &&
    typeof mediaTranscode.closeSession === 'function' &&
    typeof mediaTranscode.onRangeRequest === 'function';
}

function hasValidLocale(locale) {
  if(!isSafeHostObject(locale)) {
    return false;
  }
  return typeof locale.getSystemFormatting === 'function';
}

export function isElectronHost(win = typeof window !== 'undefined' ? window : undefined) {
  const helpers = readRawElectronHelpers(win);
  if(!helpers) {
    return false;
  }
  return typeof helpers.openExternal === 'function' ||
    typeof helpers.setContentProtection === 'function' ||
    hasValidMultimodal(helpers.multimodal) ||
    hasValidBridge(helpers.bridge) ||
    hasValidAutomation(helpers.automation) ||
    hasValidWindowControls(helpers.windowControls) ||
    hasValidPip(helpers.pip) ||
    hasValidPrefs(helpers.desktopPrefs) ||
    hasValidDownloads(helpers.downloads) ||
    hasValidSpellcheck(helpers.spellcheck) ||
    hasValidProxy(helpers.proxy) ||
    hasValidPopout(helpers.popout) ||
    hasValidMediaTranscode(helpers.mediaTranscode);
}

export function createElectronAdapter(win = typeof window !== 'undefined' ? window : undefined) {
  const helpers = readRawElectronHelpers(win);
  if(!helpers) {
    return null;
  }

  const nav = win?.navigator || (typeof navigator !== 'undefined' ? navigator : null);
  const rawWindow = hasValidWindowControls(helpers.windowControls) ? helpers.windowControls : null;
  const platform = typeof rawWindow?.platform === 'string' && rawWindow.platform ? rawWindow.platform : 'linux';

  const windowSub = rawWindow ? Object.freeze({
    os: platform,
    platform,
    isCustomWindow: Boolean(rawWindow.isCustomWindow),
    close: typeof rawWindow.close === 'function' ? () => rawWindow.close() : null,
    minimize: typeof rawWindow.minimize === 'function' ? () => rawWindow.minimize() : null,
    toggleMaximize: typeof rawWindow.toggleMaximize === 'function' ? () => rawWindow.toggleMaximize() : null
  }) : null;

  const multimodal = hasValidMultimodal(helpers.multimodal) ? helpers.multimodal : null;
  const bridge = hasValidBridge(helpers.bridge) ? helpers.bridge : null;
  const automation = hasValidAutomation(helpers.automation) ? helpers.automation : null;

  const pip = hasValidPip(helpers.pip) ? Object.freeze({
    supported: Boolean(helpers.pip.supported),
    focusMainWindow: typeof helpers.pip.focusMainWindow === 'function'
      ? () => helpers.pip.focusMainWindow()
      : null,
    enterNativePip: null,
    setVideoPlaying: null
  }) : null;

  const prefs = hasValidPrefs(helpers.desktopPrefs) ? Object.freeze({
    get: typeof helpers.desktopPrefs.get === 'function' ? () => helpers.desktopPrefs.get() : null,
    set: typeof helpers.desktopPrefs.set === 'function' ? (patch) => helpers.desktopPrefs.set(patch) : null
  }) : null;

  const downloads = hasValidDownloads(helpers.downloads) ? helpers.downloads : null;
  const spellcheck = hasValidSpellcheck(helpers.spellcheck) ? helpers.spellcheck : null;
  const proxy = hasValidProxy(helpers.proxy) ? helpers.proxy : null;
  const mediaTranscode = hasValidMediaTranscode(helpers.mediaTranscode) ? helpers.mediaTranscode : null;
  const locale = hasValidLocale(helpers.locale) ? Object.freeze({
    getSystemFormatting: () => helpers.locale.getSystemFormatting(),
    refreshSystemFormatting: typeof helpers.locale.refreshSystemFormatting === 'function'
      ? () => helpers.locale.refreshSystemFormatting()
      : null
  }) : null;

  const rawPopout = hasValidPopout(helpers.popout) ? helpers.popout : null;
  const popout = rawPopout ? Object.freeze({
    openChat: typeof rawPopout.openChat === 'function'
      ? (payload) => rawPopout.openChat(payload)
      : (typeof rawPopout.openChatPopout === 'function'
        ? (payload) => rawPopout.openChatPopout(payload)
        : null),
    openMedia: typeof rawPopout.openMedia === 'function'
      ? (payload) => rawPopout.openMedia(payload)
      : (typeof rawPopout.openMediaPopout === 'function'
        ? (payload) => rawPopout.openMediaPopout(payload)
        : null),
    openChatPopout: typeof rawPopout.openChatPopout === 'function'
      ? (payload) => rawPopout.openChatPopout(payload)
      : null,
    openMediaPopout: typeof rawPopout.openMediaPopout === 'function'
      ? (payload) => rawPopout.openMediaPopout(payload)
      : null,
    closeAll: typeof rawPopout.closeAll === 'function' ? () => rawPopout.closeAll() : null,
    list: typeof rawPopout.list === 'function' ? () => rawPopout.list() : null
  }) : null;

  const saveFile = async(options = {}) => {
    const {
      blob,
      content,
      url,
      fileName = 'download',
      displayName,
      mimeType = '',
      saveAs = false,
      peerId,
      mid,
      onComplete
    } = options || {};

    const nativeSaveFn = saveAs
      ? (typeof downloads?.saveFileAs === 'function' ? downloads.saveFileAs : null)
      : (typeof downloads?.saveToDownloads === 'function' ? downloads.saveToDownloads : null);

    if(nativeSaveFn) {
      const data = await blobOrContentToUint8Array({blob, content, url, mimeType});
      if(data) {
        const res = await nativeSaveFn({
          fileName,
          displayName: displayName || fileName,
          mimeType: mimeType || blob?.type || '',
          data,
          ...(peerId !== undefined ? {peerId} : {}),
          ...(mid !== undefined ? {mid} : {})
        });
        onComplete?.();
        return res;
      }
    }

    return saveFileInBrowser(options, win);
  };

  const shell = {
    openExternal: typeof helpers.openExternal === 'function'
      ? (url) => helpers.openExternal(url)
      : null,
    setContentProtection: typeof helpers.setContentProtection === 'function'
      ? (enabled) => helpers.setContentProtection(Boolean(enabled))
      : null,
    share: null,
    haptic: null,
    toast: null,
    copyText: typeof nav?.clipboard?.writeText === 'function'
      ? (text) => nav.clipboard.writeText(String(text || ''))
      : null,
    readText: typeof nav?.clipboard?.readText === 'function'
      ? () => nav.clipboard.readText()
      : null,
    saveFile
  };

  return createPlatformHost({
    id: PLATFORM_IDS.ELECTRON,
    os: platform,
    isNative: true,
    isDesktop: true,
    isMobile: false,
    shell,
    window: windowSub,
    multimodal,
    bridge,
    automation,
    pip,
    prefs,
    downloads,
    spellcheck,
    proxy,
    popout,
    mediaTranscode,
    locale,
    raw: helpers
  });
}
