const {
  EXTERNAL_SERVICE_CONFIG,
  isExternalMode,
  isValidControlTarget,
  isValidMode,
  normalizeTargetMode,
  parseHttpUrl,
  SERVICE_INTERNAL_CHANNELS,
  MULTIMODAL_MODES
} = require('../multimodalConstants');
const {MAX_CONSOLE_ENTRIES} = require('./sessionPermissions');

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

function createNavigationActions({
  getActiveMode,
  getWebContents,
  ensureView,
  buildViewSummary,
  emitStateChange,
  openExternal,
  pendingDeliveries,
  consoleBuffers
}) {
  let deliveryCounter = 0;

  async function navigate(target, url, options = {}) {
    if(typeof url !== 'string' || !url.trim()) {
      throw new Error('Navigation URL must be a non-empty string');
    }

    const parsed = parseHttpUrl(url);
    if(!parsed) {
      let rawProtocol;
      try {
        rawProtocol = new URL(url).protocol;
      } catch(_error) {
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

  function openExternalView(target) {
    const normalizedTarget = target || getActiveMode();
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

  return {
    deliverShareToView,
    getConsoleLogs,
    goBack,
    goForward,
    injectScript,
    navigate,
    openDevTools,
    openExternalView,
    reload
  };
}

module.exports = {
  createNavigationActions
};
