const {
  AUTOMATION_CHANNELS,
  isWebContentsUsable,
  isWindowUsable,
  SERVICE_INTERNAL_CHANNELS
} = require('./multimodalConstants');
const {
  appendTimelineEntry,
  AUTOMATION_SCHEMA_VERSION,
  createEmptyStore,
  DEFAULT_ALBUM_DEBOUNCE_MS,
  DEFAULT_CLIPBOARD_POLL_MS,
  DEFAULT_TELEGRAM_RPC_TIMEOUT_MS,
  MAX_RUN_LOGS,
  MAX_SEEN_KEYS,
  normalizeAction,
  normalizePeerId,
  normalizeRule,
  VALID_ACTION_TYPES,
  VALID_MEDIA_FILTERS,
  VALID_TRIGGER_TYPES
} = require('./automation/ruleNormalizer');
const {
  buildSeenKey,
  buildSyntheticTestEvent,
  extractUrlsFromText,
  matchesAutomationFilters,
  matchesTrigger,
  pruneSeenKeys,
  renderAutomationTemplate
} = require('./automation/filters');
const {
  loadStore,
  saveStoreToDisk,
  snapshotAutomationState
} = require('./automation/store');
const {createPendingJobHandlers} = require('./automation/pendingJobs');
const {createRuleExecutor} = require('./automation/ruleExecutor');

function createAutomationEngine({
  storePath = null,
  mainWindow = null,
  multimodal = null,
  shareBridge = null,
  ipcMain = null,
  clipboard = null,
  Notification = null,
  now = () => Date.now(),
  albumDebounceMs = DEFAULT_ALBUM_DEBOUNCE_MS,
  clipboardPollMs = DEFAULT_CLIPBOARD_POLL_MS,
  telegramRpcTimeoutMs = DEFAULT_TELEGRAM_RPC_TIMEOUT_MS,
  isOnline = null,
  initialOnline = true
} = {}) {
  const store = loadStore(storePath, now);
  const pendingTelegramRpcs = new Map();
  const albumTimers = new Map();
  const incomingAlbumBuckets = new Map();
  const registeredIpc = [];
  let rpcCounter = 0;
  let runCounter = 0;
  let jobCounter = 0;
  let clipboardTimer = null;
  let lastClipboardText = '';
  let expiryTimer = null;
  let destroyed = false;

  const isDestroyed = () => destroyed;
  const nextRunId = (ts = now()) => `run_${ts}_${++runCounter}`;
  const nextJobId = (ts = now()) => `job_${ts}_${++jobCounter}`;
  const saveStore = () => saveStoreToDisk(storePath, store, now);
  const getState = () => snapshotAutomationState(store);

  function getTelegramWebContents() {
    if(multimodal && typeof multimodal.getWebContents === 'function') {
      try {
        const wc = multimodal.getWebContents('telegram', {createIfMissing: false});
        if(isWebContentsUsable(wc)) {
          return wc;
        }
      } catch(_error) {}
    }
    if(isWindowUsable(mainWindow) && isWebContentsUsable(mainWindow.webContents)) {
      return mainWindow.webContents;
    }
    return null;
  }

  function emitStateChange() {
    if(destroyed) {
      return;
    }
    const snapshot = getState();
    const sentTo = new Set();

    if(isWindowUsable(mainWindow) && isWebContentsUsable(mainWindow.webContents)) {
      mainWindow.webContents.send?.(AUTOMATION_CHANNELS.stateChanged, snapshot);
      sentTo.add(mainWindow.webContents);
    }

    const tgWc = getTelegramWebContents();
    if(tgWc && !sentTo.has(tgWc)) {
      tgWc.send?.(AUTOMATION_CHANNELS.stateChanged, snapshot);
    }
  }

  function pushRunLog(entry) {
    store.runs.unshift(entry);
    if(store.runs.length > MAX_RUN_LOGS) {
      store.runs.length = MAX_RUN_LOGS;
    }
  }

  function findRule(ruleId) {
    return store.rules.find((r) => r.id === ruleId) || null;
  }

  function findRun(runId) {
    return store.runs.find((r) => r.id === runId) || null;
  }

  function clearSeenKey(seenKey) {
    if(typeof seenKey === 'string' && seenKey && Object.prototype.hasOwnProperty.call(store.seenKeys, seenKey)) {
      delete store.seenKeys[seenKey];
      return true;
    }
    return false;
  }

  function recordProgress(job, run, {at = now(), status = 'info', text, msgId = null, updateLastStatus = false}) {
    if(!text) {
      return;
    }
    if(job) {
      appendTimelineEntry(job, {at, status, text, msgId});
      if(updateLastStatus) {
        job.lastStatusText = text;
        job.lastStatusAt = at;
      }
    }
    if(run) {
      appendTimelineEntry(run, {at, status, text, msgId});
      if(updateLastStatus) {
        run.lastStatusText = text;
        run.lastStatusAt = at;
      }
    }
  }

  const forwardRpcTimeoutMs = telegramRpcTimeoutMs === DEFAULT_TELEGRAM_RPC_TIMEOUT_MS ?
    60000 :
    telegramRpcTimeoutMs;

  async function requestTelegramRuntime(action, payload = {}, timeoutMs = (action === 'forward' ? forwardRpcTimeoutMs : telegramRpcTimeoutMs)) {
    const tgWc = getTelegramWebContents();
    if(!tgWc || typeof tgWc.send !== 'function') {
      throw new Error('Telegram view is not ready');
    }

    const requestId = `tg-auto-${now()}-${++rpcCounter}`;

    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingTelegramRpcs.delete(requestId);
        reject(new Error(`Timed out waiting for Telegram automation action: ${action}`));
      }, timeoutMs);

      pendingTelegramRpcs.set(requestId, {
        resolve: (result) => {
          clearTimeout(timer);
          pendingTelegramRpcs.delete(requestId);
          resolve(result);
        },
        reject: (err) => {
          clearTimeout(timer);
          pendingTelegramRpcs.delete(requestId);
          reject(err);
        }
      });

      try {
        tgWc.send(AUTOMATION_CHANNELS.telegramRequest, {requestId, action, payload});
      } catch(error) {
        clearTimeout(timer);
        pendingTelegramRpcs.delete(requestId);
        reject(error);
      }
    });
  }

  function showNotification(title, body) {
    if(!Notification) {
      return false;
    }
    try {
      if(typeof Notification.isSupported === 'function' && !Notification.isSupported()) {
        return false;
      }
      const notif = new Notification({title: title || 'Ugram Automation', body: body || ''});
      notif.show?.();
      return true;
    } catch(_error) {
      return false;
    }
  }

  let pendingJobHandlers = null;
  const executor = createRuleExecutor({
    store,
    shareBridge,
    clipboard,
    now,
    isDestroyed,
    nextRunId,
    nextJobId,
    pushRunLog,
    clearSeenKey,
    recordProgress,
    saveStore,
    emitStateChange,
    pruneExpiredPendingJobs: () => pendingJobHandlers.pruneExpiredPendingJobs(),
    requestTelegramRuntime,
    showNotification,
    setLastClipboardText: (text) => {
      lastClipboardText = text;
    }
  });

  pendingJobHandlers = createPendingJobHandlers({
    store,
    albumTimers,
    incomingAlbumBuckets,
    albumDebounceMs,
    now,
    isDestroyed,
    findRule,
    findRun,
    clearSeenKey,
    recordProgress,
    saveStore,
    emitStateChange,
    getState,
    requestTelegramRuntime,
    handleEvent: executor.handleEvent,
    isOnline,
    initialOnline
  });

  const {
    cancelPendingJob,
    flushPendingJobForward,
    getDeferredForwardJobIds,
    handleTelegramIncoming,
    isTelegramOnline,
    pruneExpiredPendingJobs,
    resumeDeferredForwards,
    setTelegramOnline
  } = pendingJobHandlers;
  const {executeRuleForEvent, handleEvent} = executor;

  function reconcileClipboardWatcher() {
    const needsClipboard = !destroyed &&
      store.masterEnabled &&
      clipboard &&
      typeof clipboard.readText === 'function' &&
      store.rules.some((rule) => rule.enabled && rule.trigger?.type === 'clipboard.url');

    if(!needsClipboard) {
      if(clipboardTimer) {
        clearInterval(clipboardTimer);
        clipboardTimer = null;
      }
      return;
    }

    if(clipboardTimer) {
      return;
    }

    try {
      lastClipboardText = String(clipboard.readText() || '');
    } catch(_error) {
      lastClipboardText = '';
    }

    clipboardTimer = setInterval(() => {
      if(destroyed || !store.masterEnabled) {
        return;
      }
      let current = '';
      try {
        current = String(clipboard.readText() || '');
      } catch(_error) {
        return;
      }
      if(!current || current === lastClipboardText) {
        return;
      }
      lastClipboardText = current;
      const urls = extractUrlsFromText(current);
      if(urls.length === 0) {
        return;
      }
      const primaryUrl = urls[0];
      void handleEvent({
        type:      'clipboard.url',
        itemKey:   primaryUrl,
        url:       primaryUrl,
        text:      current.trim(),
        title:     '',
        author:    '',
        hasMedia:  false,
        source:    'clipboard',
        timestamp: now()
      });
    }, clipboardPollMs);
    clipboardTimer.unref?.();
  }

  function saveRule(ruleInput) {
    const existingIdx = ruleInput?.id ? store.rules.findIndex((r) => r.id === ruleInput.id) : -1;
    const existing = existingIdx !== -1 ? store.rules[existingIdx] : null;
    const normalized = normalizeRule(ruleInput, existing, now);

    if(existingIdx !== -1) {
      store.rules[existingIdx] = normalized;
    } else {
      store.rules.unshift(normalized);
    }

    saveStore();
    reconcileClipboardWatcher();
    emitStateChange();
    return {rule: normalized, state: getState()};
  }

  function deleteRule(ruleId) {
    const idx = store.rules.findIndex((r) => r.id === ruleId);
    if(idx === -1) {
      return {deletedId: null, state: getState()};
    }

    store.rules.splice(idx, 1);

    for(let i = store.pendingJobs.length - 1; i >= 0; i--) {
      const job = store.pendingJobs[i];
      if(job.ruleId === ruleId) {
        const timer = albumTimers.get(job.id);
        if(timer) {
          clearTimeout(timer);
          albumTimers.delete(job.id);
        }
        store.pendingJobs.splice(i, 1);
      }
    }

    saveStore();
    reconcileClipboardWatcher();
    emitStateChange();
    return {deletedId: ruleId, state: getState()};
  }

  function toggleRule(ruleId, enabled) {
    const rule = findRule(ruleId);
    if(!rule) {
      throw new Error(`Automation rule not found: ${String(ruleId)}`);
    }
    rule.enabled = typeof enabled === 'boolean' ? enabled : !rule.enabled;
    rule.updatedAt = now();
    saveStore();
    reconcileClipboardWatcher();
    emitStateChange();
    return {rule, state: getState()};
  }

  function setMasterEnabled(enabled) {
    const next = Boolean(enabled);
    if(store.masterEnabled !== next) {
      store.masterEnabled = next;
      saveStore();
      reconcileClipboardWatcher();
      emitStateChange();
    }
    return getState();
  }

  async function testRule(ruleId, sampleEvent = null) {
    const rule = findRule(ruleId);
    if(!rule) {
      throw new Error(`Automation rule not found: ${String(ruleId)}`);
    }
    const event = sampleEvent && typeof sampleEvent === 'object'
      ? {type: rule.trigger.type, timestamp: now(), ...sampleEvent}
      : buildSyntheticTestEvent(rule, now);

    const run = await executeRuleForEvent(rule, event, {bypassDedupe: true, isTest: true});
    return {run, state: getState()};
  }

  function clearRuns() {
    store.runs = [];
    saveStore();
    emitStateChange();
    return getState();
  }

  function deleteRun(runId) {
    if(typeof runId !== 'string' || !runId.trim()) {
      return {deletedId: null, state: getState()};
    }
    const idx = store.runs.findIndex((r) => r.id === runId);
    if(idx === -1) {
      return {deletedId: null, state: getState()};
    }
    store.runs.splice(idx, 1);
    saveStore();
    emitStateChange();
    return {deletedId: runId, state: getState()};
  }

  function pruneRuns({olderThanMs = 0, keepCount = null} = {}) {
    const currentTs = now();
    const isActiveRun = (run) => run?.status === 'waiting_reply' || run?.status === 'running';
    let removedCount = 0;

    if(Number.isFinite(Number(olderThanMs)) && Number(olderThanMs) > 0) {
      const cutoff = currentTs - Number(olderThanMs);
      const next = [];
      for(const run of store.runs) {
        const ts = run.finishedAt || run.startedAt || 0;
        if(!isActiveRun(run) && ts <= cutoff) {
          removedCount += 1;
        } else {
          next.push(run);
        }
      }
      store.runs = next;
    } else {
      const keep = Number.isFinite(Number(keepCount)) && Number(keepCount) >= 0 ? Math.floor(Number(keepCount)) : 5;
      let keptFinished = 0;
      const next = [];
      for(const run of store.runs) {
        if(isActiveRun(run)) {
          next.push(run);
        } else if(keptFinished < keep) {
          keptFinished += 1;
          next.push(run);
        } else {
          removedCount += 1;
        }
      }
      store.runs = next;
    }

    if(removedCount > 0) {
      saveStore();
      emitStateChange();
    }
    return {removedCount, state: getState()};
  }

  async function openTelegramChat(peerId, msgId = null) {
    const normalizedPeerId = normalizePeerId(peerId);
    if(normalizedPeerId === null) {
      throw new Error('Missing peerId to open Telegram chat');
    }
    const parsedMsgId = msgId !== null && msgId !== undefined && msgId !== '' ? Number(msgId) : null;
    const normalizedMsgId = parsedMsgId !== null && Number.isFinite(parsedMsgId) ? parsedMsgId : null;

    if(multimodal && typeof multimodal.focusWorkspace === 'function') {
      await multimodal.focusWorkspace('telegram');
    }

    return await requestTelegramRuntime(
      'openChat',
      {peerId: normalizedPeerId, msgId: normalizedMsgId},
      Math.min(telegramRpcTimeoutMs, 6000)
    );
  }

  function clearSeen(ruleId = null) {
    if(typeof ruleId === 'string' && ruleId.trim()) {
      const prefix = `${ruleId.trim()}::`;
      for(const key of Object.keys(store.seenKeys)) {
        if(key.startsWith(prefix)) {
          delete store.seenKeys[key];
        }
      }
    } else {
      store.seenKeys = {};
    }
    saveStore();
    emitStateChange();
    return getState();
  }

  async function listTelegramPeers() {
    try {
      const res = await requestTelegramRuntime('listPeers', {}, Math.min(telegramRpcTimeoutMs, 6000));
      return {
        peers: Array.isArray(res?.peers) ? res.peers : [],
        error: null
      };
    } catch(error) {
      return {
        peers: [],
        error: error?.message || 'Unable to load Telegram chats'
      };
    }
  }

  async function triggerManual(event = {}) {
    const runs = await handleEvent({
      source:    'bridge',
      timestamp: now(),
      ...event,
      type:      'manual.bridge'
    });
    return {runs, state: getState()};
  }

  function onServiceAutomationEvent(_event, payload) {
    void handleEvent(payload);
  }

  function onTelegramIncomingIpc(_event, payload) {
    void handleTelegramIncoming(payload);
  }

  function onTelegramResponseIpc(_event, payload) {
    const requestId = payload?.requestId;
    if(!requestId) {
      return;
    }
    const pending = pendingTelegramRpcs.get(requestId);
    if(!pending) {
      return;
    }
    if(payload.ok === false) {
      pending.reject(new Error(payload.error || 'Telegram automation action failed'));
    } else {
      pending.resolve(payload.result);
    }
  }

  function registerIpc() {
    if(!ipcMain) {
      return;
    }

    const bindHandle = (channel, handler) => {
      ipcMain.handle(channel, handler);
      registeredIpc.push(['handle', channel, handler]);
    };

    const bindOn = (channel, handler) => {
      ipcMain.on(channel, handler);
      registeredIpc.push(['on', channel, handler]);
    };

    bindHandle(AUTOMATION_CHANNELS.getState, () => getState());
    bindHandle(AUTOMATION_CHANNELS.saveRule, (_event, rule) => saveRule(rule));
    bindHandle(AUTOMATION_CHANNELS.deleteRule, (_event, ruleId) => deleteRule(ruleId));
    bindHandle(AUTOMATION_CHANNELS.toggleRule, (_event, payload) => toggleRule(payload?.ruleId ?? payload, payload?.enabled));
    bindHandle(AUTOMATION_CHANNELS.setMasterEnabled, (_event, enabled) => setMasterEnabled(enabled));
    bindHandle(AUTOMATION_CHANNELS.testRule, (_event, payload) => testRule(payload?.ruleId ?? payload, payload?.sampleEvent));
    bindHandle(AUTOMATION_CHANNELS.clearRuns, () => clearRuns());
    bindHandle(AUTOMATION_CHANNELS.deleteRun, (_event, runId) => deleteRun(runId));
    bindHandle(AUTOMATION_CHANNELS.pruneRuns, (_event, options) => pruneRuns(options || {}));
    bindHandle(AUTOMATION_CHANNELS.clearSeen, (_event, ruleId) => clearSeen(ruleId));
    bindHandle(AUTOMATION_CHANNELS.cancelPendingJob, (_event, jobId) => cancelPendingJob(jobId));
    bindHandle(AUTOMATION_CHANNELS.openChat, (_event, payload) => openTelegramChat(payload?.peerId ?? payload, payload?.msgId));
    bindHandle(AUTOMATION_CHANNELS.listTelegramPeers, () => listTelegramPeers());
    bindHandle(AUTOMATION_CHANNELS.triggerManual, (_event, payload) => triggerManual(payload));

    bindOn(SERVICE_INTERNAL_CHANNELS.automationEvent, onServiceAutomationEvent);
    bindOn(AUTOMATION_CHANNELS.telegramIncoming, onTelegramIncomingIpc);
    bindOn(AUTOMATION_CHANNELS.telegramResponse, onTelegramResponseIpc);
  }

  function destroy() {
    if(destroyed) {
      return;
    }
    destroyed = true;

    if(clipboardTimer) {
      clearInterval(clipboardTimer);
      clipboardTimer = null;
    }
    if(expiryTimer) {
      clearInterval(expiryTimer);
      expiryTimer = null;
    }
    for(const timer of albumTimers.values()) {
      clearTimeout(timer);
    }
    albumTimers.clear();

    for(const bucket of incomingAlbumBuckets.values()) {
      clearTimeout(bucket.timer);
    }
    incomingAlbumBuckets.clear();

    for(const pending of pendingTelegramRpcs.values()) {
      pending.reject(new Error('Automation engine destroyed'));
    }
    pendingTelegramRpcs.clear();

    if(ipcMain) {
      for(const [kind, channel, handler] of registeredIpc) {
        if(kind === 'handle') {
          ipcMain.removeHandler?.(channel);
        } else {
          ipcMain.removeListener?.(channel, handler);
        }
      }
      registeredIpc.length = 0;
    }
  }

  registerIpc();
  reconcileClipboardWatcher();

  expiryTimer = setInterval(() => {
    if(!destroyed && store.pendingJobs.length > 0) {
      pruneExpiredPendingJobs();
    }
  }, 15000);
  expiryTimer.unref?.();

  return {
    cancelPendingJob,
    clearRuns,
    clearSeen,
    deleteRule,
    deleteRun,
    destroy,
    flushPendingJobForward,
    getDeferredForwardJobIds,
    getState,
    handleEvent,
    handleTelegramIncoming,
    isTelegramOnline,
    listTelegramPeers,
    openTelegramChat,
    pruneExpiredPendingJobs,
    pruneRuns,
    resumeDeferredForwards,
    saveRule,
    setMasterEnabled,
    setTelegramOnline,
    testRule,
    toggleRule,
    triggerManual
  };
}

module.exports = {
  AUTOMATION_CHANNELS,
  AUTOMATION_SCHEMA_VERSION,
  buildSeenKey,
  buildSyntheticTestEvent,
  createAutomationEngine,
  createEmptyStore,
  extractUrlsFromText,
  loadStore,
  matchesAutomationFilters,
  matchesTrigger,
  MAX_RUN_LOGS,
  MAX_SEEN_KEYS,
  normalizeAction,
  normalizePeerId,
  normalizeRule,
  pruneSeenKeys,
  renderAutomationTemplate,
  VALID_ACTION_TYPES,
  VALID_MEDIA_FILTERS,
  VALID_TRIGGER_TYPES
};
