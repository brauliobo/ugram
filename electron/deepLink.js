const path = require('node:path');
const {
  isWebContentsUsable,
  isWindowUsable,
  MULTIMODAL_MODES
} = require('./multimodalConstants');

const DEEP_LINK_PROTOCOLS = Object.freeze(['tg', 'ugram']);
const DEEP_LINK_SCHEME_RE = /^(?:tg|ugram):\/\//i;
const DEFAULT_READY_POLL_MS = 150;
const DEFAULT_READY_TIMEOUT_MS = 15000;
const MAX_PENDING_DEEP_LINKS = 16;

function cleanCandidateUrl(value) {
  if(typeof value !== 'string') {
    return '';
  }

  const trimmed = value.trim();
  if((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith('\'') && trimmed.endsWith('\''))) {
    return trimmed.slice(1, -1).trim();
  }

  return trimmed;
}

function normalizeDeepLinkUrl(value) {
  const cleaned = cleanCandidateUrl(value);
  if(!cleaned || !DEEP_LINK_SCHEME_RE.test(cleaned)) {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch(_error) {
    return null;
  }

  if(parsed.protocol === 'tg:') {
    return {
      rawUrl:    parsed.toString(),
      targetUrl: parsed.toString(),
      mode:      'telegram'
    };
  }

  if(parsed.protocol === 'ugram:') {
    const host = parsed.hostname.toLowerCase();
    // Skip the packaged app's internal custom protocol origin (ugram://app/...).
    if(host === 'app') {
      return null;
    }

    if(MULTIMODAL_MODES.includes(host)) {
      const embeddedUrl = cleanCandidateUrl(parsed.searchParams.get('url') || '');
      return {
        rawUrl:    parsed.toString(),
        targetUrl: embeddedUrl || null,
        mode:      host
      };
    }

    if(host === 'open') {
      const embeddedUrl = cleanCandidateUrl(parsed.searchParams.get('url') || '');
      if(!embeddedUrl) {
        return null;
      }
      const nested = normalizeDeepLinkUrl(embeddedUrl);
      if(nested) {
        return nested;
      }
      return {
        rawUrl:    parsed.toString(),
        targetUrl: embeddedUrl,
        mode:      null
      };
    }

    if(host === 'tg') {
      const rest = parsed.pathname.replace(/^\/+/, '');
      const tgUrl = `tg://${rest}${parsed.search}${parsed.hash}`;
      return {
        rawUrl:    parsed.toString(),
        targetUrl: tgUrl,
        mode:      'telegram'
      };
    }

    const rewritten = parsed.toString().replace(/^ugram:/i, 'tg:');
    return {
      rawUrl:    parsed.toString(),
      targetUrl: rewritten,
      mode:      'telegram'
    };
  }

  return null;
}

function isDeepLinkUrl(value) {
  return normalizeDeepLinkUrl(value) !== null;
}

function extractDeepLinkFromArgv(argv) {
  if(!Array.isArray(argv)) {
    return null;
  }

  for(const arg of argv) {
    const normalized = normalizeDeepLinkUrl(arg);
    if(normalized) {
      return normalized.rawUrl;
    }
  }

  return null;
}

function registerDeepLinkProtocols(app, {
  execPath = process.execPath,
  argv = process.argv,
  defaultApp = Boolean(process.defaultApp)
} = {}) {
  const results = {};
  for(const scheme of DEEP_LINK_PROTOCOLS) {
    results[scheme] = false;
  }

  if(!app || typeof app.setAsDefaultProtocolClient !== 'function') {
    return results;
  }

  const useDevArgs = defaultApp && Array.isArray(argv) && argv.length >= 2 && typeof argv[1] === 'string' && argv[1].trim().length > 0;
  const resolvedEntry = useDevArgs ? path.resolve(argv[1]) : null;

  for(const scheme of DEEP_LINK_PROTOCOLS) {
    try {
      results[scheme] = resolvedEntry
        ? Boolean(app.setAsDefaultProtocolClient(scheme, execPath, [resolvedEntry]))
        : Boolean(app.setAsDefaultProtocolClient(scheme));
    } catch(error) {
      console.warn(`Failed to register protocol client (${scheme}://):`, error?.message || error);
      results[scheme] = false;
    }
  }

  return results;
}

function createDeepLinkManager({
  getWindow = () => null,
  getMultimodal = () => null,
  focusWindow = null,
  readyPollMs = DEFAULT_READY_POLL_MS,
  readyTimeoutMs = DEFAULT_READY_TIMEOUT_MS
} = {}) {
  const pendingQueue = [];
  let attachedWc = null;
  let telegramLoaded = false;
  let flushing = false;
  let destroyed = false;
  let retryTimer = null;

  function clearRetryTimer() {
    if(retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function bringWindowToFront() {
    if(typeof focusWindow === 'function') {
      focusWindow();
      return;
    }

    const win = getWindow?.();
    if(!isWindowUsable(win)) {
      return;
    }
    if(win.isMinimized?.()) {
      win.restore?.();
    }
    if(!win.isVisible?.()) {
      win.show?.();
    }
    win.focus?.();
  }

  function detachTelegramListener() {
    if(attachedWc && typeof attachedWc.removeListener === 'function') {
      attachedWc.removeListener('did-finish-load', onTelegramDidFinishLoad);
      attachedWc.removeListener('destroyed', onTelegramDestroyed);
    }
    attachedWc = null;
  }

  function onTelegramDidFinishLoad() {
    telegramLoaded = true;
    void flushPending();
  }

  function onTelegramDestroyed() {
    detachTelegramListener();
    telegramLoaded = false;
  }

  function getTelegramWebContents(multimodal) {
    if(!multimodal || typeof multimodal.getWebContents !== 'function') {
      return null;
    }

    try {
      const wc = multimodal.getWebContents('telegram', {createIfMissing: false});
      return isWebContentsUsable(wc) ? wc : null;
    } catch(_error) {
      return null;
    }
  }

  function isWebContentsLoaded(wc) {
    if(!isWebContentsUsable(wc)) {
      return false;
    }
    const loading = typeof wc.isLoading === 'function' ? Boolean(wc.isLoading()) : false;
    const currentUrl = typeof wc.getURL === 'function' ? String(wc.getURL() || '') : '';
    if(loading) {
      return false;
    }
    if(!currentUrl || currentUrl === 'about:blank') {
      return telegramLoaded;
    }
    return true;
  }

  function attachTelegramWebContents(wc) {
    if(!isWebContentsUsable(wc)) {
      return false;
    }

    if(attachedWc === wc) {
      if(isWebContentsLoaded(wc)) {
        telegramLoaded = true;
      }
      return true;
    }

    detachTelegramListener();
    attachedWc = wc;
    telegramLoaded = isWebContentsLoaded(wc);

    if(typeof wc.on === 'function') {
      wc.on('did-finish-load', onTelegramDidFinishLoad);
      wc.on('destroyed', onTelegramDestroyed);
    }

    if(telegramLoaded && pendingQueue.length > 0) {
      void flushPending();
    }

    return true;
  }

  function attachToMultimodal(multimodal) {
    const targetMultimodal = multimodal || getMultimodal?.();
    if(!targetMultimodal) {
      return false;
    }

    const wc = getTelegramWebContents(targetMultimodal);
    if(wc) {
      attachTelegramWebContents(wc);
    }

    if(pendingQueue.length > 0 && telegramLoaded) {
      void flushPending();
    }
    return Boolean(wc);
  }

  async function waitForAppImManager(wc) {
    if(!isWebContentsUsable(wc) || typeof wc.executeJavaScript !== 'function') {
      return true;
    }

    const deadline = Date.now() + Math.max(0, readyTimeoutMs);
    while(!destroyed && isWebContentsUsable(wc)) {
      try {
        const ready = await wc.executeJavaScript(
          'Boolean(window.appImManager && typeof window.appImManager.openUrl === "function")',
          true
        );
        if(ready !== false) {
          return true;
        }
      } catch(_error) {
        return false;
      }

      if(Date.now() >= deadline || readyPollMs <= 0) {
        return false;
      }

      await new Promise((resolve) => {
        retryTimer = setTimeout(() => {
          retryTimer = null;
          resolve();
        }, readyPollMs);
        retryTimer.unref?.();
      });
    }

    return false;
  }

  async function dispatchEntry(entry) {
    const multimodal = getMultimodal?.();
    if(!multimodal) {
      return false;
    }

    bringWindowToFront();

    if(entry.mode && !entry.targetUrl) {
      if(typeof multimodal.focusWorkspace === 'function') {
        await multimodal.focusWorkspace(entry.mode);
        return true;
      }
      return false;
    }

    const targetUrl = entry.targetUrl || entry.rawUrl;
    const needsTelegram = entry.mode === 'telegram';

    if(needsTelegram) {
      const wc = getTelegramWebContents(multimodal);
      if(wc) {
        attachTelegramWebContents(wc);
        if(!isWebContentsLoaded(wc)) {
          return false;
        }
        const imReady = await waitForAppImManager(wc);
        if(!imReady) {
          return false;
        }
      } else if(!telegramLoaded) {
        return false;
      }
    }

    if(typeof multimodal.routeCrossLink === 'function') {
      try {
        const handled = await multimodal.routeCrossLink(targetUrl, {sourceMode: 'deep-link', force: true});
        if(handled) {
          return true;
        }
      } catch(error) {
        console.warn(`Failed to route deep link (${targetUrl}):`, error?.message || error);
      }
    }

    if(needsTelegram) {
      if(typeof multimodal.focusWorkspace === 'function') {
        await multimodal.focusWorkspace('telegram');
      }
      const wc = getTelegramWebContents(multimodal) ||
        (typeof multimodal.getWebContents === 'function'
          ? multimodal.getWebContents('telegram', {createIfMissing: true})
          : null);
      if(isWebContentsUsable(wc) && typeof wc.executeJavaScript === 'function') {
        const serializedUrl = JSON.stringify(targetUrl);
        try {
          const opened = await wc.executeJavaScript(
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
          return Boolean(opened);
        } catch(error) {
          console.warn(`Failed to execute appImManager.openUrl for (${targetUrl}):`, error?.message || error);
          return false;
        }
      }
    }

    return false;
  }

  async function flushPending() {
    if(destroyed || flushing || pendingQueue.length === 0) {
      return 0;
    }

    const multimodal = getMultimodal?.();
    if(!multimodal) {
      return 0;
    }

    const wc = getTelegramWebContents(multimodal);
    if(wc) {
      attachTelegramWebContents(wc);
    }

    flushing = true;
    let dispatchedCount = 0;

    try {
      while(!destroyed && pendingQueue.length > 0) {
        const next = pendingQueue[0];
        const ok = await dispatchEntry(next);
        if(!ok) {
          break;
        }
        pendingQueue.shift();
        dispatchedCount += 1;
      }
    } finally {
      flushing = false;
    }

    return dispatchedCount;
  }

  function handleUrl(urlString) {
    if(destroyed) {
      return false;
    }

    const normalized = normalizeDeepLinkUrl(urlString);
    if(!normalized) {
      return false;
    }

    if(pendingQueue.length >= MAX_PENDING_DEEP_LINKS) {
      pendingQueue.shift();
    }
    pendingQueue.push(normalized);

    const multimodal = getMultimodal?.();
    if(multimodal) {
      const wc = getTelegramWebContents(multimodal);
      if(wc) {
        attachTelegramWebContents(wc);
      }
      if(!normalized.mode || normalized.mode !== 'telegram' || telegramLoaded || !wc) {
        void flushPending();
      }
    }

    return true;
  }

  function handleArgv(argv) {
    const url = extractDeepLinkFromArgv(argv);
    if(!url) {
      return null;
    }
    return handleUrl(url) ? url : null;
  }

  function markTelegramReady() {
    telegramLoaded = true;
    return flushPending();
  }

  function getPendingUrls() {
    return pendingQueue.map((entry) => entry.rawUrl);
  }

  function getPendingUrl() {
    return pendingQueue[0]?.rawUrl || null;
  }

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;
    clearRetryTimer();
    detachTelegramListener();
    pendingQueue.length = 0;
  }

  return {
    attachTelegramWebContents,
    attachToMultimodal,
    destroy,
    flushPending,
    getPendingUrl,
    getPendingUrls,
    handleArgv,
    handleUrl,
    markTelegramReady
  };
}

module.exports = {
  createDeepLinkManager,
  DEEP_LINK_PROTOCOLS,
  extractDeepLinkFromArgv,
  isDeepLinkUrl,
  normalizeDeepLinkUrl,
  registerDeepLinkProtocols
};
