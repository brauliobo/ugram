const MULTIMODAL_STATE_KEY = Symbol.for('ugram.multimodal.state');
const BRIDGE_CHANNEL_NAME = 'ugram-multimodal-bridge';
const MAX_BRIDGE_HISTORY = 100;

export const MULTIMODAL_MODES = Object.freeze([
  Object.freeze({
    id: 'telegram',
    label: 'Telegram',
    url: 'https://web.telegram.org/k/',
    shortcut: 'Ctrl+1'
  }),
  Object.freeze({
    id: 'x',
    label: 'X',
    url: 'https://x.com/home',
    shortcut: 'Ctrl+2'
  }),
  Object.freeze({
    id: 'whatsapp',
    label: 'WhatsApp',
    url: 'https://web.whatsapp.com/',
    shortcut: 'Ctrl+3'
  })
]);

export const MULTIMODAL_MODE_IDS = Object.freeze(MULTIMODAL_MODES.map((m) => m.id));

const MODE_MAP = Object.freeze(
  MULTIMODAL_MODES.reduce((acc, mode) => {
    acc[mode.id] = mode;
    return acc;
  }, {})
);

function createDefaultViews() {
  return {
    telegram: {
      url: MODE_MAP.telegram.url,
      title: MODE_MAP.telegram.label,
      unreadCount: 0,
      loading: false,
      canGoBack: false,
      canGoForward: false
    },
    x: {
      url: MODE_MAP.x.url,
      title: MODE_MAP.x.label,
      unreadCount: 0,
      loading: false,
      canGoBack: false,
      canGoForward: false
    },
    whatsapp: {
      url: MODE_MAP.whatsapp.url,
      title: MODE_MAP.whatsapp.label,
      unreadCount: 0,
      loading: false,
      canGoBack: false,
      canGoForward: false
    }
  };
}

function createInitialState() {
  return {
    activeMode: 'telegram',
    isElectronMultimodal: false,
    views: createDefaultViews(),
    overlayVisible: false,
    bridgeOpen: false,
    bridgeHistory: [],
    lastToast: null,
    listeners: new Set(),
    incomingListeners: new Set(),
    electronUnsubs: [],
    broadcastChannel: null,
    keydownHandler: null,
    toastTimer: null,
    lastBounds: null,
    initialized: false,
    companionWindows: {},
    hmrRevision: 0
  };
}

const state = globalThis[MULTIMODAL_STATE_KEY] || (globalThis[MULTIMODAL_STATE_KEY] = createInitialState());
state.hmrRevision = (state.hmrRevision || 0) + 1;

export function isValidMode(mode) {
  return typeof mode === 'string' && Object.prototype.hasOwnProperty.call(MODE_MAP, mode);
}

export function getModeMeta(mode) {
  return MODE_MAP[mode] || MODE_MAP.telegram;
}

export function getElectronMultimodalApi() {
  const helpers = typeof window !== 'undefined' ? window.electronHelpers : undefined;
  if(!helpers || (typeof Node !== 'undefined' && helpers instanceof Node)) {
    return null;
  }
  const mm = helpers.multimodal;
  if(mm && typeof mm.switchMode === 'function' && typeof mm.getState === 'function') {
    return mm;
  }
  return null;
}

export function getElectronBridgeApi() {
  const helpers = typeof window !== 'undefined' ? window.electronHelpers : undefined;
  if(!helpers || (typeof Node !== 'undefined' && helpers instanceof Node)) {
    return null;
  }
  const bridge = helpers.bridge;
  if(bridge && typeof bridge.share === 'function' && typeof bridge.getHistory === 'function') {
    return bridge;
  }
  return null;
}

export function composeShareText(text, url) {
  const cleanText = typeof text === 'string' ? text.trim() : '';
  const cleanUrl = typeof url === 'string' ? url.trim() : '';
  if(cleanText && cleanUrl) {
    if(cleanText.includes(cleanUrl)) {
      return cleanText;
    }
    return `${cleanText}\n${cleanUrl}`;
  }
  return cleanText || cleanUrl || '';
}

export function buildShareIntentUrl(target, payload) {
  const cleanText = typeof payload?.text === 'string' ? payload.text.trim() : '';
  const cleanUrl = typeof payload?.url === 'string' ? payload.url.trim() : '';
  const composed = composeShareText(cleanText, cleanUrl);
  if(target === 'x') {
    const params = new URLSearchParams();
    if(cleanText) {
      params.set('text', cleanText);
    }
    if(cleanUrl && !cleanText.includes(cleanUrl)) {
      params.set('url', cleanUrl);
    }
    const qs = params.toString();
    return qs ? `https://x.com/intent/post?${qs}` : 'https://x.com/intent/post';
  }
  if(target === 'whatsapp') {
    const params = new URLSearchParams();
    if(composed) {
      params.set('text', composed);
    }
    const qs = params.toString();
    return qs ? `https://wa.me/?${qs}` : 'https://web.whatsapp.com/';
  }
  return null;
}

export function normalizeSharePayload(payload = {}) {
  const files = Array.isArray(payload.files) ? payload.files
    .filter((f) => f && (typeof f.dataUrl === 'string' || f instanceof File || f instanceof Blob))
    .map((f, index) => ({
      name: typeof f.name === 'string' && f.name.trim() ? f.name.trim() : `attachment-${index + 1}`,
      mime: typeof f.mime === 'string' && f.mime.trim() ? f.mime.trim() : (typeof f.type === 'string' && f.type ? f.type : 'application/octet-stream'),
      dataUrl: typeof f.dataUrl === 'string' ? f.dataUrl : '',
      size: typeof f.size === 'number' ? f.size : 0
    })) : [];

  const text = typeof payload.text === 'string' ? payload.text.trim() : '';
  const url = typeof payload.url === 'string' ? payload.url.trim() : '';
  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  const author = typeof payload.author === 'string' ? payload.author.trim() : '';
  const source = isValidMode(payload.source) ? payload.source : state.activeMode || 'telegram';
  const target = isValidMode(payload.target) ? payload.target : 'telegram';
  const kind = typeof payload.kind === 'string' && payload.kind.trim() ?
    payload.kind.trim() :
    (files.length ? 'media' : (url && !text ? 'link' : 'text'));

  const id = typeof payload.id === 'string' && payload.id.trim() ?
    payload.id.trim() :
    `share_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    source,
    target,
    kind,
    text,
    url,
    title,
    author,
    files,
    switchTab: payload.switchTab !== undefined ? Boolean(payload.switchTab) : false,
    createdAt: typeof payload.createdAt === 'number' ? payload.createdAt : Date.now(),
    meta: payload.meta && typeof payload.meta === 'object' ? {...payload.meta} : undefined
  };
}

function cloneViews(views) {
  return {
    telegram: {...views.telegram},
    x: {...views.x},
    whatsapp: {...views.whatsapp}
  };
}

function getSnapshot() {
  return {
    activeMode: state.activeMode,
    isElectronMultimodal: state.isElectronMultimodal,
    views: cloneViews(state.views),
    overlayVisible: state.overlayVisible,
    bridgeOpen: state.bridgeOpen,
    bridgeHistory: state.bridgeHistory.slice(),
    lastToast: state.lastToast ? {...state.lastToast} : null,
    modes: MULTIMODAL_MODES,
    hmrRevision: state.hmrRevision
  };
}

function emitState() {
  const snapshot = getSnapshot();
  state.listeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch(err) {
      console.error('[ugram-multimodal] state listener failed', err);
    }
  });
}

function emitIncoming(item) {
  state.incomingListeners.forEach((listener) => {
    try {
      listener(item);
    } catch(err) {
      console.error('[ugram-multimodal] incoming listener failed', err);
    }
  });
}

function applyExternalState(remoteState) {
  if(!remoteState || typeof remoteState !== 'object') {
    return;
  }
  if(isValidMode(remoteState.activeMode)) {
    state.activeMode = remoteState.activeMode;
  }
  if(typeof remoteState.overlayVisible === 'boolean') {
    state.overlayVisible = remoteState.overlayVisible;
  }
  if(remoteState.views && typeof remoteState.views === 'object') {
    for(const modeId of MULTIMODAL_MODE_IDS) {
      if(remoteState.views[modeId] && typeof remoteState.views[modeId] === 'object') {
        state.views[modeId] = {
          ...state.views[modeId],
          ...remoteState.views[modeId]
        };
      }
    }
  }
  emitState();
}

function upsertHistoryItem(item) {
  const normalized = normalizeSharePayload(item);
  const existingIdx = state.bridgeHistory.findIndex((entry) => entry.id === normalized.id);
  if(existingIdx !== -1) {
    state.bridgeHistory.splice(existingIdx, 1);
  }
  state.bridgeHistory.unshift(normalized);
  if(state.bridgeHistory.length > MAX_BRIDGE_HISTORY) {
    state.bridgeHistory.length = MAX_BRIDGE_HISTORY;
  }
  return normalized;
}

function replaceHistory(items) {
  if(!Array.isArray(items)) {
    return;
  }
  state.bridgeHistory = items.slice(0, MAX_BRIDGE_HISTORY).map((entry) => normalizeSharePayload(entry));
  emitState();
}

function cleanupElectronBindings() {
  while(state.electronUnsubs.length) {
    const unsub = state.electronUnsubs.pop();
    try {
      if(typeof unsub === 'function') {
        unsub();
      }
    } catch(err) {
      // Ignore cleanup errors from stale listeners
    }
  }
}

function cleanupBroadcastChannel() {
  if(state.broadcastChannel) {
    try {
      state.broadcastChannel.close();
    } catch(err) {
      // Ignore close errors
    }
    state.broadcastChannel = null;
  }
}

function cleanupKeyboardListener() {
  if(state.keydownHandler && typeof window !== 'undefined') {
    window.removeEventListener('keydown', state.keydownHandler, true);
    state.keydownHandler = null;
  }
}

function setupBroadcastChannel() {
  cleanupBroadcastChannel();
  if(typeof BroadcastChannel !== 'function') {
    return;
  }
  try {
    const channel = new BroadcastChannel(BRIDGE_CHANNEL_NAME);
    channel.onmessage = (event) => {
      const msg = event?.data;
      if(!msg || typeof msg !== 'object') {
        return;
      }
      if(msg.type === 'share' && msg.item) {
        const normalized = upsertHistoryItem(msg.item);
        emitState();
        if(normalized.target === 'telegram') {
          emitIncoming(normalized);
        }
      } else if(msg.type === 'clear') {
        state.bridgeHistory = [];
        emitState();
      }
    };
    state.broadcastChannel = channel;
  } catch(err) {
    state.broadcastChannel = null;
  }
}

function bindKeyboardShortcuts() {
  cleanupKeyboardListener();
  if(typeof window === 'undefined') {
    return;
  }
  const onKeyDown = (event) => {
    if(event.defaultPrevented || !event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }
    if(!event.shiftKey) {
      if(event.key === '1') {
        event.preventDefault();
        void switchModeImpl('telegram');
        return;
      }
      if(event.key === '2') {
        event.preventDefault();
        void switchModeImpl('x');
        return;
      }
      if(event.key === '3') {
        event.preventDefault();
        void switchModeImpl('whatsapp');
        return;
      }
    }
    if(event.shiftKey && typeof event.key === 'string' && event.key.toLowerCase() === 'b') {
      event.preventDefault();
      toggleBridgeImpl();
    }
  };
  window.addEventListener('keydown', onKeyDown, true);
  state.keydownHandler = onKeyDown;
}

async function initImpl() {
  const mmApi = getElectronMultimodalApi();
  const bridgeApi = getElectronBridgeApi();
  state.isElectronMultimodal = Boolean(mmApi);

  cleanupElectronBindings();

  if(mmApi) {
    if(typeof mmApi.onStateChange === 'function') {
      const unsub = mmApi.onStateChange((nextState) => {
        applyExternalState(nextState);
      });
      if(typeof unsub === 'function') {
        state.electronUnsubs.push(unsub);
      }
    }
    try {
      const initial = await mmApi.getState();
      applyExternalState(initial);
    } catch(err) {
      console.error('[ugram-multimodal] failed to load initial Electron state', err);
    }
  }

  if(bridgeApi) {
    if(typeof bridgeApi.onIncoming === 'function') {
      const unsub = bridgeApi.onIncoming((item) => {
        const normalized = upsertHistoryItem(item);
        emitState();
        emitIncoming(normalized);
      });
      if(typeof unsub === 'function') {
        state.electronUnsubs.push(unsub);
      }
    }
    if(typeof bridgeApi.onUpdate === 'function') {
      const unsub = bridgeApi.onUpdate((payload) => {
        replaceHistory(Array.isArray(payload) ? payload : payload?.history);
      });
      if(typeof unsub === 'function') {
        state.electronUnsubs.push(unsub);
      }
    }
    try {
      const history = await bridgeApi.getHistory({limit: MAX_BRIDGE_HISTORY});
      replaceHistory(Array.isArray(history) ? history : history?.history);
    } catch(err) {
      console.error('[ugram-multimodal] failed to load initial bridge history', err);
    }
  } else {
    setupBroadcastChannel();
  }

  bindKeyboardShortcuts();
  state.initialized = true;
  emitState();
  return getSnapshot();
}

async function setOverlayVisibleImpl(visible) {
  const next = Boolean(visible);
  state.overlayVisible = next;
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.setOverlayVisible === 'function') {
    await mmApi.setOverlayVisible(next);
  }
  emitState();
  return next;
}

async function switchModeImpl(mode) {
  if(!isValidMode(mode)) {
    throw new Error(`Unsupported Ugram mode: ${String(mode)}`);
  }
  state.activeMode = mode;
  const mmApi = getElectronMultimodalApi();
  if(mmApi) {
    state.isElectronMultimodal = true;
    const remoteState = await mmApi.switchMode(mode);
    if(remoteState && typeof remoteState === 'object') {
      applyExternalState(remoteState);
    }
    if(mode !== 'telegram' && state.bridgeOpen) {
      await setOverlayVisibleImpl(true);
    } else if(mode === 'telegram' && state.overlayVisible) {
      await setOverlayVisibleImpl(false);
    }
    if(mode !== 'telegram' && state.lastBounds && typeof mmApi.setBounds === 'function') {
      await mmApi.setBounds(state.lastBounds);
    }
  } else {
    state.overlayVisible = mode !== 'telegram' && state.bridgeOpen;
  }
  emitState();
  return getSnapshot();
}

function setBoundsImpl(rect) {
  if(!rect || typeof rect !== 'object') {
    return;
  }
  const rounded = {
    x: Math.max(0, Math.round(Number(rect.x) || 0)),
    y: Math.max(0, Math.round(Number(rect.y) || 0)),
    width: Math.max(0, Math.round(Number(rect.width) || 0)),
    height: Math.max(0, Math.round(Number(rect.height) || 0))
  };
  const prev = state.lastBounds;
  if(prev && prev.x === rounded.x && prev.y === rounded.y && prev.width === rounded.width && prev.height === rounded.height) {
    return;
  }
  state.lastBounds = rounded;
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.setBounds === 'function') {
    return mmApi.setBounds(rounded);
  }
}

function toggleBridgeImpl(force) {
  const next = typeof force === 'boolean' ? force : !state.bridgeOpen;
  state.bridgeOpen = next;
  const shouldOverlay = state.activeMode !== 'telegram' ? next : false;
  if(state.overlayVisible !== shouldOverlay) {
    void setOverlayVisibleImpl(shouldOverlay);
  } else {
    emitState();
  }
  return next;
}

function openCompanionWindowImpl(mode, customUrl) {
  const meta = getModeMeta(mode);
  const targetUrl = customUrl || state.views[meta.id]?.url || meta.url;
  if(typeof window === 'undefined' || typeof window.open !== 'function') {
    return null;
  }
  const popup = window.open(targetUrl, `ugram_companion_${meta.id}`, 'width=1120,height=800');
  if(popup) {
    state.companionWindows[meta.id] = popup;
    try {
      popup.focus();
    } catch(err) {
      // Ignore cross-origin focus error
    }
  }
  return popup;
}

async function navigateImpl(mode, url) {
  const targetMode = isValidMode(mode) ? mode : state.activeMode;
  const targetUrl = typeof url === 'string' && url.trim() ? url.trim() : getModeMeta(targetMode).url;
  state.views[targetMode] = {
    ...state.views[targetMode],
    url: targetUrl
  };
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.navigate === 'function') {
    await mmApi.navigate(targetMode, targetUrl);
  } else if(targetMode !== 'telegram') {
    openCompanionWindowImpl(targetMode, targetUrl);
  }
  emitState();
}

async function reloadImpl(mode, ignoreCache = false) {
  const targetMode = isValidMode(mode) ? mode : state.activeMode;
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.reload === 'function') {
    await mmApi.reload(targetMode, {ignoreCache: Boolean(ignoreCache)});
  } else if(targetMode !== 'telegram') {
    openCompanionWindowImpl(targetMode);
  }
}

async function goBackImpl(mode) {
  const targetMode = isValidMode(mode) ? mode : state.activeMode;
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.goBack === 'function') {
    await mmApi.goBack(targetMode);
  }
}

async function goForwardImpl(mode) {
  const targetMode = isValidMode(mode) ? mode : state.activeMode;
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.goForward === 'function') {
    await mmApi.goForward(targetMode);
  }
}

async function openExternalViewImpl(mode) {
  const targetMode = isValidMode(mode) ? mode : state.activeMode;
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.openExternalView === 'function') {
    await mmApi.openExternalView(targetMode);
    return;
  }
  const targetUrl = state.views[targetMode]?.url || getModeMeta(targetMode).url;
  const helpers = typeof window !== 'undefined' ? window.electronHelpers : undefined;
  if(helpers && typeof helpers.openExternal === 'function') {
    helpers.openExternal(targetUrl);
    return;
  }
  openCompanionWindowImpl(targetMode, targetUrl);
}

function showToastImpl(message, kind = 'info', duration = 3200) {
  if(state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  if(!message) {
    state.lastToast = null;
    emitState();
    return;
  }
  const toast = {
    id: Date.now(),
    message: String(message),
    kind,
    createdAt: Date.now()
  };
  state.lastToast = toast;
  emitState();
  if(duration > 0) {
    state.toastTimer = setTimeout(() => {
      if(state.lastToast && state.lastToast.id === toast.id) {
        state.lastToast = null;
        state.toastTimer = null;
        emitState();
      }
    }, duration);
  }
}

async function shareImpl(payload) {
  const normalized = normalizeSharePayload(payload);
  const bridgeApi = getElectronBridgeApi();
  if(bridgeApi) {
    const saved = await bridgeApi.share(normalized);
    const savedItem = saved && typeof saved === 'object' && saved.item ? saved.item : saved;
    const result = upsertHistoryItem(savedItem || normalized);
    emitState();
    if(normalized.switchTab && result.target && result.target !== state.activeMode) {
      await switchModeImpl(result.target);
    }
    showToastImpl(`Shared to ${getModeMeta(result.target).label}`);
    return result;
  }

  const saved = upsertHistoryItem(normalized);
  if(state.broadcastChannel) {
    try {
      state.broadcastChannel.postMessage({type: 'share', item: saved});
    } catch(err) {
      // Ignore broadcast errors
    }
  }
  emitState();

  if(saved.target === 'telegram') {
    emitIncoming(saved);
  } else if(payload?.openIntent) {
    const intentUrl = buildShareIntentUrl(saved.target, saved);
    if(intentUrl) {
      openCompanionWindowImpl(saved.target, intentUrl);
    }
  }

  if(normalized.switchTab && saved.target !== state.activeMode) {
    await switchModeImpl(saved.target);
  }
  showToastImpl(`Shared to ${getModeMeta(saved.target).label}`);
  return saved;
}

async function getHistoryImpl(limit) {
  const bridgeApi = getElectronBridgeApi();
  if(bridgeApi) {
    const remote = await bridgeApi.getHistory(typeof limit === 'number' ? {limit} : undefined);
    replaceHistory(Array.isArray(remote) ? remote : remote?.history);
  }
  if(typeof limit === 'number' && limit > 0) {
    return state.bridgeHistory.slice(0, limit);
  }
  return state.bridgeHistory.slice();
}

async function clearHistoryImpl() {
  const bridgeApi = getElectronBridgeApi();
  if(bridgeApi && typeof bridgeApi.clearHistory === 'function') {
    await bridgeApi.clearHistory();
  } else if(state.broadcastChannel) {
    try {
      state.broadcastChannel.postMessage({type: 'clear'});
    } catch(err) {
      // Ignore broadcast errors
    }
  }
  state.bridgeHistory = [];
  emitState();
}

async function deliverImpl(id, target, opts = {}) {
  const targetMode = isValidMode(target) ? target : 'telegram';
  const item = state.bridgeHistory.find((entry) => entry.id === id);
  const bridgeApi = getElectronBridgeApi();

  if(targetMode === 'telegram') {
    if(opts.switchTab !== false && state.activeMode !== 'telegram') {
      await switchModeImpl('telegram');
    }
    if(state.bridgeOpen && opts.keepBridgeOpen !== true) {
      toggleBridgeImpl(false);
    }
    if(item) {
      const deliveryItem = {...item, target: 'telegram', _deliveryOptions: opts};
      emitIncoming(deliveryItem);
      showToastImpl('Delivering to Telegram');
      return {delivered: true, id: item.id, target: 'telegram'};
    }
  }

  if(bridgeApi && typeof bridgeApi.deliver === 'function') {
    const result = await bridgeApi.deliver({id, target: targetMode, ...opts});
    if(opts.switchTab !== false && targetMode !== state.activeMode) {
      await switchModeImpl(targetMode);
    }
    showToastImpl(`Delivered to ${getModeMeta(targetMode).label}`);
    return result;
  }

  if(!item) {
    throw new Error(`Bridge share item not found: ${String(id)}`);
  }

  const intentUrl = buildShareIntentUrl(targetMode, item);
  if(intentUrl) {
    openCompanionWindowImpl(targetMode, intentUrl);
  }
  if(opts.switchTab !== false && targetMode !== state.activeMode) {
    await switchModeImpl(targetMode);
  }
  showToastImpl(`Opened ${getModeMeta(targetMode).label} share intent`);
  return {delivered: true, id: item.id, target: targetMode, intentUrl};
}

function subscribeImpl(listener) {
  if(typeof listener !== 'function') {
    return () => {};
  }
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

function onIncomingShareImpl(listener) {
  if(typeof listener !== 'function') {
    return () => {};
  }
  state.incomingListeners.add(listener);
  return () => {
    state.incomingListeners.delete(listener);
  };
}

function resetForTestsImpl() {
  cleanupElectronBindings();
  cleanupBroadcastChannel();
  cleanupKeyboardListener();
  if(state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  state.activeMode = 'telegram';
  state.isElectronMultimodal = false;
  state.views = createDefaultViews();
  state.overlayVisible = false;
  state.bridgeOpen = false;
  state.bridgeHistory = [];
  state.lastToast = null;
  state.listeners.clear();
  state.incomingListeners.clear();
  state.lastBounds = null;
  state.initialized = false;
  state.companionWindows = {};
}

export const multimodalController = {
  get modes() {
    return MULTIMODAL_MODES;
  },
  init: (...args) => initImpl(...args),
  getState: () => getSnapshot(),
  subscribe: (...args) => subscribeImpl(...args),
  onIncomingShare: (...args) => onIncomingShareImpl(...args),
  switchMode: (...args) => switchModeImpl(...args),
  setBounds: (...args) => setBoundsImpl(...args),
  setOverlayVisible: (...args) => setOverlayVisibleImpl(...args),
  toggleBridge: (...args) => toggleBridgeImpl(...args),
  openBridge: () => toggleBridgeImpl(true),
  closeBridge: () => toggleBridgeImpl(false),
  navigate: (...args) => navigateImpl(...args),
  reload: (...args) => reloadImpl(...args),
  goBack: (...args) => goBackImpl(...args),
  goForward: (...args) => goForwardImpl(...args),
  openExternalView: (...args) => openExternalViewImpl(...args),
  openCompanionWindow: (...args) => openCompanionWindowImpl(...args),
  share: (...args) => shareImpl(...args),
  getHistory: (...args) => getHistoryImpl(...args),
  clearHistory: (...args) => clearHistoryImpl(...args),
  deliver: (...args) => deliverImpl(...args),
  showToast: (...args) => showToastImpl(...args),
  resetForTests: () => resetForTestsImpl()
};

export default multimodalController;

if(import.meta.hot) {
  import.meta.hot.accept();
}
