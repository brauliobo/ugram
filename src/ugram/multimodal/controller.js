import {
  BRIDGE_CHANNEL_NAME,
  buildShareIntentUrl,
  clampBounds,
  composeShareText,
  DEFAULT_DRAWER_WIDTH,
  getElectronAutomationApi,
  getElectronBridgeApi,
  getElectronMultimodalApi,
  getModeMeta,
  getSafeElectronHelpers,
  isValidMode,
  MAX_BRIDGE_HISTORY,
  MODE_MAP,
  MULTIMODAL_MODE_IDS,
  MULTIMODAL_MODES,
  normalizeSharePayload as normalizeSharePayloadBase
} from '@/ugram/multimodal/constants';
import {
  createEmptyAutomationState,
  createRuleFromTemplate,
  normalizeAutomationRule
} from '@/ugram/multimodal/automationTemplates';
import {
  destroyTelegramAutomationRuntime,
  initTelegramAutomationRuntime,
  listCachedTelegramPeers,
  openTelegramChat
} from '@/ugram/multimodal/telegramAutomationRuntime';
import {
  addTelegramAccount,
  listTelegramAccounts,
  switchTelegramAccount
} from '@/ugram/multimodal/telegramAccounts';

export {
  buildShareIntentUrl,
  composeShareText,
  getElectronAutomationApi,
  getElectronBridgeApi,
  getElectronMultimodalApi,
  getModeMeta,
  isValidMode,
  MULTIMODAL_MODE_IDS,
  MULTIMODAL_MODES
};

const MULTIMODAL_STATE_KEY = Symbol.for('ugram.multimodal.state');
const AUTOMATION_STORAGE_KEY = 'ugram-automations-v1';
const DEFAULT_ACCOUNT_ID = 'default';
const DEFAULT_ACCOUNT_LABEL = 'Account 1';
const MAX_ACCOUNT_LABEL_LENGTH = 40;

function createDefaultAccount(modeId) {
  return {
    id: DEFAULT_ACCOUNT_ID,
    label: DEFAULT_ACCOUNT_LABEL,
    partition: `persist:ugram-${modeId}`,
    unreadCount: 0,
    created: false,
    active: true,
    title: MODE_MAP[modeId].label,
    url: MODE_MAP[modeId].url
  };
}

function createDefaultTelegramAccount() {
  return {
    id: '1',
    accountNumber: 1,
    label: DEFAULT_ACCOUNT_LABEL,
    subtitle: '',
    unreadCount: 0,
    created: true,
    active: true,
    isDefault: true,
    removable: false,
    renamable: false
  };
}

function createDefaultView(modeId) {
  const base = {
    url: MODE_MAP[modeId].url,
    title: MODE_MAP[modeId].label,
    unreadCount: 0,
    loading: false,
    canGoBack: false,
    canGoForward: false
  };
  if(modeId === 'telegram') {
    base.activeAccountId = '1';
    base.accounts = [createDefaultTelegramAccount()];
    base.canAddAccount = true;
    base.maxAccounts = 3;
  } else {
    base.activeAccountId = DEFAULT_ACCOUNT_ID;
    base.accounts = [createDefaultAccount(modeId)];
  }
  return base;
}

function createDefaultViews() {
  return MULTIMODAL_MODE_IDS.reduce((acc, modeId) => {
    acc[modeId] = createDefaultView(modeId);
    return acc;
  }, {});
}

function createInitialState() {
  return {
    activeMode: 'telegram',
    isElectronMultimodal: false,
    isShellHost: false,
    isPopoverHost: false,
    isEmbeddedTelegram: false,
    isolatedShell: false,
    views: createDefaultViews(),
    overlayVisible: false,
    drawerWidth: DEFAULT_DRAWER_WIDTH,
    drawerRightInset: 0,
    bridgeOpen: false,
    accountMenuOpen: false,
    bridgeHistory: [],
    bridgeHistoryVersion: 0,
    automationState: createEmptyAutomationState(),
    telegramPeers: [],
    lastToast: null,
    listeners: new Set(),
    incomingListeners: new Set(),
    electronUnsubs: [],
    broadcastChannel: null,
    pendingAccountRequests: new Map(),
    accountRequestSeq: 0,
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
if(typeof state.bridgeHistoryVersion !== 'number') {
  state.bridgeHistoryVersion = 0;
}
if(typeof state.accountMenuOpen !== 'boolean') {
  state.accountMenuOpen = false;
}
if(typeof state.isShellHost !== 'boolean') {
  state.isShellHost = false;
}
if(typeof state.isPopoverHost !== 'boolean') {
  state.isPopoverHost = false;
}
if(typeof state.isEmbeddedTelegram !== 'boolean') {
  state.isEmbeddedTelegram = false;
}
if(typeof state.isolatedShell !== 'boolean') {
  state.isolatedShell = false;
}
if(!(state.pendingAccountRequests instanceof Map)) {
  state.pendingAccountRequests = new Map();
}
if(typeof state.accountRequestSeq !== 'number') {
  state.accountRequestSeq = 0;
}
if(typeof state.drawerWidth !== 'number' || !Number.isFinite(state.drawerWidth) || state.drawerWidth <= 0) {
  state.drawerWidth = DEFAULT_DRAWER_WIDTH;
}
if(typeof state.drawerRightInset !== 'number' || !Number.isFinite(state.drawerRightInset)) {
  state.drawerRightInset = 0;
}
if(!state.automationState || typeof state.automationState !== 'object') {
  state.automationState = createEmptyAutomationState();
}
if(!Array.isArray(state.telegramPeers)) {
  state.telegramPeers = [];
}

for(const modeId of MULTIMODAL_MODE_IDS) {
  if(!state.views[modeId]) {
    state.views[modeId] = createDefaultView(modeId);
  } else if(modeId === 'telegram') {
    if(!state.views[modeId].activeAccountId) {
      state.views[modeId].activeAccountId = '1';
    }
    if(!Array.isArray(state.views[modeId].accounts) || !state.views[modeId].accounts.length) {
      state.views[modeId].accounts = [createDefaultTelegramAccount()];
    }
    if(typeof state.views[modeId].canAddAccount !== 'boolean') {
      state.views[modeId].canAddAccount = true;
    }
    if(typeof state.views[modeId].maxAccounts !== 'number') {
      state.views[modeId].maxAccounts = 3;
    }
  } else {
    if(!state.views[modeId].activeAccountId) {
      state.views[modeId].activeAccountId = DEFAULT_ACCOUNT_ID;
    }
    if(!Array.isArray(state.views[modeId].accounts) || !state.views[modeId].accounts.length) {
      state.views[modeId].accounts = [createDefaultAccount(modeId)];
    }
  }
}

export function normalizeSharePayload(payload = {}) {
  return normalizeSharePayloadBase(payload, state.activeMode || 'telegram');
}

function cloneViews(views) {
  return MULTIMODAL_MODE_IDS.reduce((acc, modeId) => {
    const view = views[modeId];
    acc[modeId] = {
      ...view,
      ...(Array.isArray(view?.accounts) ? {accounts: view.accounts.map((a) => ({...a}))} : {})
    };
    return acc;
  }, {});
}

function isSameAccounts(a, b) {
  if(a === b) return true;
  if(!Array.isArray(a) || !Array.isArray(b)) return false;
  if(a.length !== b.length) return false;
  for(let i = 0; i < a.length; i++) {
    if(!shallowEqualObject(a[i], b[i])) return false;
  }
  return true;
}

function shallowEqualObject(a, b) {
  if(a === b) return true;
  if(!a || !b) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if(keysA.length !== keysB.length) return false;
  for(const key of keysA) {
    if(key === 'accounts') {
      if(!isSameAccounts(a[key], b[key])) return false;
    } else if(a[key] !== b[key]) {
      return false;
    }
  }
  return true;
}

function isSameHistory(a, b) {
  if(a.length !== b.length) return false;
  for(let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if(
      x.id !== y.id ||
      x.createdAt !== y.createdAt ||
      x.source !== y.source ||
      x.target !== y.target ||
      x.text !== y.text ||
      x.url !== y.url ||
      (x.files?.length || 0) !== (y.files?.length || 0)
    ) {
      return false;
    }
  }
  return true;
}

function supportsDrawerInset(mmApi) {
  return Boolean(mmApi && typeof mmApi.setDrawerInset === 'function');
}

function supportsAccountPopover(mmApi) {
  return Boolean(mmApi && typeof mmApi.setAccountPopover === 'function');
}

function resolveDrawerWidth() {
  if(typeof document !== 'undefined') {
    const drawerEl = document.getElementById('ugram-bridge-drawer');
    const measured = drawerEl ? Math.round(drawerEl.offsetWidth || 0) : 0;
    if(measured >= 240 && measured <= 720) {
      return measured;
    }
  }
  return Math.max(240, Math.round(Number(state.drawerWidth) || DEFAULT_DRAWER_WIDTH));
}

function shouldUseOverlay(mmApi = getElectronMultimodalApi()) {
  const accountMenuNeedsOverlay = Boolean(state.accountMenuOpen) && !supportsAccountPopover(mmApi);
  if(supportsDrawerInset(mmApi)) {
    if(state.isShellHost || state.isolatedShell) {
      return accountMenuNeedsOverlay;
    }
    return state.activeMode !== 'telegram' && accountMenuNeedsOverlay;
  }
  if(state.isShellHost || state.isolatedShell) {
    return Boolean(state.bridgeOpen || accountMenuNeedsOverlay);
  }
  return state.activeMode !== 'telegram' && (state.bridgeOpen || accountMenuNeedsOverlay);
}

function cloneAutomationState(source) {
  const base = source && typeof source === 'object' ? source : createEmptyAutomationState();
  return {
    version: Number(base.version) || 1,
    masterEnabled: base.masterEnabled !== false,
    rules: Array.isArray(base.rules) ? base.rules.map((r) => ({
      ...r,
      stats: r?.stats ? {...r.stats} : {triggered: 0, succeeded: 0, skipped: 0, failed: 0, lastRunAt: null},
      trigger: r?.trigger ? {...r.trigger} : {type: 'x.like'},
      filters: r?.filters ? {
        ...r.filters,
        domains: Array.isArray(r.filters.domains) ? [...r.filters.domains] : [],
        keywordIncludes: Array.isArray(r.filters.keywordIncludes) ? [...r.filters.keywordIncludes] : [],
        keywordExcludes: Array.isArray(r.filters.keywordExcludes) ? [...r.filters.keywordExcludes] : []
      } : {onlyWithLinks: false, onlyWithMedia: false, domains: [], keywordIncludes: [], keywordExcludes: [], dedupe: true},
      actions: Array.isArray(r?.actions) ? r.actions.map((a) => ({
        ...a,
        ...(Array.isArray(a?.targetPeerIds) ? {targetPeerIds: [...a.targetPeerIds]} : {}),
        ...(Array.isArray(a?.targetPeers) ? {targetPeers: a.targetPeers.map((p) => ({...p}))} : {})
      })) : []
    })) : [],
    pendingJobs: Array.isArray(base.pendingJobs) ? base.pendingJobs.map((j) => ({
      ...j,
      targetPeerIds: Array.isArray(j?.targetPeerIds) ? [...j.targetPeerIds] : [],
      targetPeers: Array.isArray(j?.targetPeers) ? j.targetPeers.map((p) => ({...p})) : [],
      sourceEvent: j?.sourceEvent && typeof j.sourceEvent === 'object' ? {...j.sourceEvent} : null,
      timeline: Array.isArray(j?.timeline) ? j.timeline.map((t) => ({...t})) : [],
      deliveries: Array.isArray(j?.deliveries) ? j.deliveries.map((d) => ({...d})) : []
    })) : [],
    runs: Array.isArray(base.runs) ? base.runs.map((r) => ({
      ...r,
      steps: Array.isArray(r?.steps) ? r.steps.map((s) => ({...s})) : [],
      timeline: Array.isArray(r?.timeline) ? r.timeline.map((t) => ({...t})) : [],
      deliveries: Array.isArray(r?.deliveries) ? r.deliveries.map((d) => ({...d})) : []
    })) : [],
    seenCount: Number(base.seenCount) || 0,
    hasTelegramWatchers: Boolean(base.hasTelegramWatchers)
  };
}

function loadLocalAutomationState() {
  if(typeof localStorage === 'undefined') {
    return createEmptyAutomationState();
  }
  try {
    const raw = localStorage.getItem(AUTOMATION_STORAGE_KEY);
    if(!raw) {
      return createEmptyAutomationState();
    }
    const parsed = JSON.parse(raw);
    return cloneAutomationState(parsed);
  } catch(err) {
    return createEmptyAutomationState();
  }
}

function saveLocalAutomationState(nextState) {
  if(typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(AUTOMATION_STORAGE_KEY, JSON.stringify(nextState));
  } catch(err) {
    // Ignore storage quota errors
  }
}

function applyAutomationState(nextState, {silent = false} = {}) {
  if(!nextState || typeof nextState !== 'object') {
    return;
  }
  state.automationState = cloneAutomationState(nextState);
  if(!silent) {
    emitState();
  }
}

function getSnapshot() {
  return {
    activeMode: state.activeMode,
    isElectronMultimodal: state.isElectronMultimodal,
    isShellHost: state.isShellHost,
    isPopoverHost: state.isPopoverHost,
    isEmbeddedTelegram: state.isEmbeddedTelegram,
    isolatedShell: state.isolatedShell,
    views: cloneViews(state.views),
    overlayVisible: state.overlayVisible,
    drawerWidth: state.drawerWidth,
    drawerRightInset: state.drawerRightInset,
    bridgeOpen: state.bridgeOpen,
    accountMenuOpen: state.accountMenuOpen,
    bridgeHistory: state.bridgeHistory.slice(),
    bridgeHistoryVersion: state.bridgeHistoryVersion,
    automationState: cloneAutomationState(state.automationState),
    telegramPeers: state.telegramPeers.map((p) => ({...p})),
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

function applyExternalState(remoteState, {silent = false} = {}) {
  if(!remoteState || typeof remoteState !== 'object') {
    return false;
  }
  let changed = false;
  if(isValidMode(remoteState.activeMode) && remoteState.activeMode !== state.activeMode) {
    state.activeMode = remoteState.activeMode;
    changed = true;
  }
  if(typeof remoteState.overlayVisible === 'boolean' && remoteState.overlayVisible !== state.overlayVisible) {
    state.overlayVisible = remoteState.overlayVisible;
    changed = true;
  }
  if(typeof remoteState.accountPopoverOpen === 'boolean' && remoteState.accountPopoverOpen !== state.accountMenuOpen) {
    state.accountMenuOpen = remoteState.accountPopoverOpen;
    changed = true;
  }
  if(typeof remoteState.drawerRightInset === 'number' && remoteState.drawerRightInset !== state.drawerRightInset) {
    state.drawerRightInset = remoteState.drawerRightInset;
    changed = true;
  }
  if(typeof remoteState.isolatedShell === 'boolean' && remoteState.isolatedShell !== state.isolatedShell) {
    state.isolatedShell = remoteState.isolatedShell;
    changed = true;
  }
  if(remoteState.views && typeof remoteState.views === 'object') {
    for(const modeId of MULTIMODAL_MODE_IDS) {
      if(remoteState.views[modeId] && typeof remoteState.views[modeId] === 'object') {
        const nextView = {
          ...state.views[modeId],
          ...remoteState.views[modeId]
        };
        if(!shallowEqualObject(state.views[modeId], nextView)) {
          state.views[modeId] = nextView;
          changed = true;
        }
      }
    }
  }
  if(changed && !silent) {
    emitState();
  }
  return changed;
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
  state.bridgeHistoryVersion += 1;
  return normalized;
}

function replaceHistory(items) {
  if(!Array.isArray(items)) {
    return;
  }
  const nextHistory = items.slice(0, MAX_BRIDGE_HISTORY).map((entry) => normalizeSharePayload(entry));
  if(isSameHistory(state.bridgeHistory, nextHistory)) {
    return;
  }
  state.bridgeHistory = nextHistory;
  state.bridgeHistoryVersion += 1;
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
  if(state.pendingAccountRequests && state.pendingAccountRequests.size) {
    for(const pending of state.pendingAccountRequests.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Multimodal channel closed'));
    }
    state.pendingAccountRequests.clear();
  }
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

function applyTelegramAccountsSummary(summary, {silent = false} = {}) {
  if(!summary || typeof summary !== 'object') {
    return false;
  }
  const prevView = state.views.telegram || createDefaultView('telegram');
  const nextView = {
    ...prevView,
    activeAccountId: summary.activeAccountId || prevView.activeAccountId || '1',
    accounts: Array.isArray(summary.accounts) && summary.accounts.length ?
      summary.accounts.map((a) => ({...a})) :
      prevView.accounts,
    canAddAccount: Boolean(summary.canAddAccount),
    maxAccounts: Number(summary.maxAccounts) || prevView.maxAccounts || 3
  };
  if(!shallowEqualObject(prevView, nextView)) {
    state.views.telegram = nextView;
    if(!silent) {
      emitState();
    }
    return true;
  }
  return false;
}

function sendTelegramAccountRpc(type, payload = {}, timeoutMs = 2500) {
  if(!state.broadcastChannel) {
    return Promise.reject(new Error('Telegram view channel is not available'));
  }
  const requestId = `tg-acc-${Date.now()}-${++state.accountRequestSeq}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      state.pendingAccountRequests.delete(requestId);
      reject(new Error('Timed out waiting for Telegram view response'));
    }, timeoutMs);
    state.pendingAccountRequests.set(requestId, {resolve, reject, timer});
    try {
      state.broadcastChannel.postMessage({type, requestId, ...payload});
    } catch(err) {
      clearTimeout(timer);
      state.pendingAccountRequests.delete(requestId);
      reject(err);
    }
  });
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

      if(msg.type === 'deliver-telegram' && msg.item) {
        if(state.isEmbeddedTelegram) {
          emitIncoming(msg.item);
        }
        return;
      }

      if(msg.type === 'toggle-bridge') {
        if(state.isShellHost) {
          toggleBridgeImpl();
        }
        return;
      }

      if(msg.type === 'shell-toast' && msg.message) {
        if(state.isShellHost) {
          showToastImpl(msg.message, msg.kind, msg.duration);
        }
        return;
      }

      if(msg.type === 'tg-accounts-snapshot' && msg.summary) {
        if(state.isShellHost || state.isPopoverHost) {
          applyTelegramAccountsSummary(msg.summary);
        }
        return;
      }

      if(msg.type === 'tg-accounts-request') {
        if(state.isEmbeddedTelegram) {
          void listTelegramAccounts().then((summary) => {
            applyTelegramAccountsSummary(summary, {silent: true});
            try {
              channel.postMessage({type: 'tg-accounts-snapshot', summary});
            } catch(err) {
              // Ignore broadcast errors
            }
          }).catch(() => {});
        }
        return;
      }

      if(msg.type === 'tg-account-switch' && msg.requestId) {
        if(state.isEmbeddedTelegram) {
          void switchTelegramAccount(msg.accountId, msg.options).then((result) => {
            try {
              channel.postMessage({type: 'tg-account-action-result', requestId: msg.requestId, result});
            } catch(err) {
              // Ignore broadcast errors
            }
          }, (err) => {
            try {
              channel.postMessage({
                type: 'tg-account-action-result',
                requestId: msg.requestId,
                error: err?.message || 'Failed to switch Telegram account'
              });
            } catch(postErr) {
              // Ignore broadcast errors
            }
          });
        }
        return;
      }

      if(msg.type === 'tg-account-add' && msg.requestId) {
        if(state.isEmbeddedTelegram) {
          void addTelegramAccount(msg.options).then((result) => {
            try {
              channel.postMessage({type: 'tg-account-action-result', requestId: msg.requestId, result});
            } catch(err) {
              // Ignore broadcast errors
            }
          }, (err) => {
            try {
              channel.postMessage({
                type: 'tg-account-action-result',
                requestId: msg.requestId,
                error: err?.message || 'Failed to add Telegram account'
              });
            } catch(postErr) {
              // Ignore broadcast errors
            }
          });
        }
        return;
      }

      if(msg.type === 'tg-account-action-result' && msg.requestId) {
        const pending = state.pendingAccountRequests.get(msg.requestId);
        if(pending) {
          clearTimeout(pending.timer);
          state.pendingAccountRequests.delete(msg.requestId);
          if(msg.error) {
            pending.reject(new Error(msg.error));
          } else {
            pending.resolve(msg.result);
          }
        }
        return;
      }

      if(getElectronBridgeApi()) {
        return;
      }

      if(msg.type === 'share' && msg.item) {
        const normalized = upsertHistoryItem(msg.item);
        emitState();
        if(normalized.target === 'telegram') {
          emitIncoming(normalized);
        }
      } else if(msg.type === 'clear') {
        if(state.bridgeHistory.length) {
          state.bridgeHistory = [];
          state.bridgeHistoryVersion += 1;
          emitState();
        }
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
    if(!event.shiftKey && typeof event.key === 'string' && /^[1-9]$/.test(event.key)) {
      const modeId = MULTIMODAL_MODE_IDS[Number(event.key) - 1];
      if(modeId) {
        event.preventDefault();
        void switchModeImpl(modeId);
        return;
      }
    }
    if(event.shiftKey && typeof event.key === 'string' && event.key.toLowerCase() === 'b') {
      event.preventDefault();
      if(state.isEmbeddedTelegram && state.broadcastChannel) {
        try {
          state.broadcastChannel.postMessage({type: 'toggle-bridge'});
          return;
        } catch(err) {
          // Fall back to local toggle
        }
      }
      toggleBridgeImpl();
    }
  };
  window.addEventListener('keydown', onKeyDown, true);
  state.keydownHandler = onKeyDown;
}

async function refreshTelegramAccountsImpl({silent = false} = {}) {
  if(state.isShellHost || state.isPopoverHost) {
    if(state.broadcastChannel) {
      try {
        state.broadcastChannel.postMessage({type: 'tg-accounts-request'});
      } catch(err) {
        // Ignore broadcast errors
      }
    }
    return buildModeAccountSummary('telegram');
  }
  try {
    const summary = await listTelegramAccounts();
    applyTelegramAccountsSummary(summary, {silent});
    if(state.isEmbeddedTelegram && state.broadcastChannel) {
      try {
        state.broadcastChannel.postMessage({type: 'tg-accounts-snapshot', summary});
      } catch(err) {
        // Ignore broadcast errors
      }
    }
    return summary;
  } catch(err) {
    return {
      mode: 'telegram',
      activeAccountId: state.views.telegram?.activeAccountId || '1',
      accounts: Array.isArray(state.views.telegram?.accounts) ?
        state.views.telegram.accounts.map((a) => ({...a})) :
        [createDefaultTelegramAccount()],
      canAddAccount: Boolean(state.views.telegram?.canAddAccount),
      maxAccounts: state.views.telegram?.maxAccounts || 3
    };
  }
}

async function initImpl(options = {}) {
  const mmApi = getElectronMultimodalApi();
  const bridgeApi = getElectronBridgeApi();
  const automationApi = getElectronAutomationApi();
  state.isElectronMultimodal = Boolean(mmApi);
  if(typeof options?.shellHost === 'boolean') {
    state.isShellHost = options.shellHost;
  }
  if(typeof options?.popoverHost === 'boolean') {
    state.isPopoverHost = options.popoverHost;
  }
  if(typeof options?.embeddedTelegram === 'boolean') {
    state.isEmbeddedTelegram = options.embeddedTelegram;
  } else if(mmApi?.isEmbeddedTelegramView) {
    state.isEmbeddedTelegram = true;
  }

  cleanupElectronBindings();
  setupBroadcastChannel();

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
        if(state.isShellHost && state.broadcastChannel) {
          try {
            state.broadcastChannel.postMessage({type: 'deliver-telegram', item: normalized});
            return;
          } catch(err) {
            // Fall through to local listeners
          }
        }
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
  }

  if(automationApi) {
    if(typeof automationApi.onStateChange === 'function') {
      const unsub = automationApi.onStateChange((nextAutomation) => {
        applyAutomationState(nextAutomation);
      });
      if(typeof unsub === 'function') {
        state.electronUnsubs.push(unsub);
      }
    }
    try {
      const initialAutomation = await automationApi.getState();
      applyAutomationState(initialAutomation, {silent: true});
    } catch(err) {
      console.error('[ugram-multimodal] failed to load initial automation state', err);
    }
  } else {
    state.automationState = loadLocalAutomationState();
  }

  if(!state.isShellHost && !state.isPopoverHost && automationApi) {
    void initTelegramAutomationRuntime().catch((err) => {
      console.warn('[ugram-multimodal] failed to initialize Telegram automation runtime', err);
    });
  }

  if(!state.isPopoverHost) {
    bindKeyboardShortcuts();
  }
  state.initialized = true;
  emitState();
  void refreshTelegramAccountsImpl();
  return getSnapshot();
}

async function syncOverlayAndInsetImpl({silent = false} = {}) {
  const mmApi = getElectronMultimodalApi();
  if(supportsDrawerInset(mmApi)) {
    const nextOverlay = shouldUseOverlay(mmApi);
    const nextRightInset = state.bridgeOpen ? resolveDrawerWidth() : 0;
    const changed = state.overlayVisible !== nextOverlay || state.drawerRightInset !== nextRightInset;
    state.overlayVisible = nextOverlay;
    state.drawerRightInset = nextRightInset;
    if(changed && !silent) {
      emitState();
    }
    if(changed && typeof mmApi.setOverlayVisible === 'function') {
      await mmApi.setOverlayVisible({open: nextOverlay, rightInset: nextRightInset});
    }
    return {overlayVisible: nextOverlay, rightInset: nextRightInset};
  }

  const nextOverlay = shouldUseOverlay(mmApi);
  const nextRightInset = state.bridgeOpen ? resolveDrawerWidth() : 0;
  const changed = state.overlayVisible !== nextOverlay || state.drawerRightInset !== nextRightInset;
  state.overlayVisible = nextOverlay;
  state.drawerRightInset = nextRightInset;
  if(changed && !silent) {
    emitState();
  }
  if(mmApi && typeof mmApi.setOverlayVisible === 'function') {
    await mmApi.setOverlayVisible(nextOverlay);
  }
  return {overlayVisible: nextOverlay, rightInset: nextRightInset};
}

async function setOverlayVisibleImpl(visibleOrOptions, {silent = false} = {}) {
  const mmApi = getElectronMultimodalApi();
  if(visibleOrOptions && typeof visibleOrOptions === 'object') {
    const nextOverlay = visibleOrOptions.hideView !== undefined
      ? Boolean(visibleOrOptions.hideView)
      : (visibleOrOptions.open !== undefined ? Boolean(visibleOrOptions.open) : state.overlayVisible);
    const nextInset = visibleOrOptions.rightInset !== undefined
      ? Math.max(0, Math.round(Number(visibleOrOptions.rightInset) || 0))
      : state.drawerRightInset;
    const changed = state.overlayVisible !== nextOverlay || state.drawerRightInset !== nextInset;
    state.overlayVisible = nextOverlay;
    state.drawerRightInset = nextInset;
    if(changed && !silent) {
      emitState();
    }
    if(changed && mmApi && typeof mmApi.setOverlayVisible === 'function') {
      await mmApi.setOverlayVisible({open: nextOverlay, rightInset: nextInset});
    }
    return nextOverlay;
  }

  const next = Boolean(visibleOrOptions);
  const changed = state.overlayVisible !== next;
  state.overlayVisible = next;
  if(changed && !silent) {
    emitState();
  }
  if(changed && mmApi && typeof mmApi.setOverlayVisible === 'function') {
    await mmApi.setOverlayVisible(next);
  }
  return next;
}

function setDrawerWidthImpl(width) {
  const parsed = Math.max(240, Math.min(720, Math.round(Number(width) || DEFAULT_DRAWER_WIDTH)));
  if(state.drawerWidth === parsed) {
    return parsed;
  }
  state.drawerWidth = parsed;
  if(state.bridgeOpen) {
    void syncOverlayAndInsetImpl();
  } else {
    emitState();
  }
  return parsed;
}

async function switchModeImpl(mode) {
  if(!isValidMode(mode)) {
    throw new Error(`Unsupported Ugram mode: ${String(mode)}`);
  }
  let changed = state.activeMode !== mode;
  state.activeMode = mode;
  if(state.accountMenuOpen) {
    state.accountMenuOpen = false;
    changed = true;
  }
  const mmApi = getElectronMultimodalApi();
  if(mmApi) {
    if(!state.isElectronMultimodal) {
      state.isElectronMultimodal = true;
      changed = true;
    }
    const remoteState = await mmApi.switchMode(mode);
    if(remoteState && typeof remoteState === 'object') {
      if(applyExternalState(remoteState, {silent: true})) {
        changed = true;
      }
    }
    if(supportsDrawerInset(mmApi)) {
      const prevOverlay = state.overlayVisible;
      const prevInset = state.drawerRightInset;
      await syncOverlayAndInsetImpl({silent: true});
      if(state.overlayVisible !== prevOverlay || state.drawerRightInset !== prevInset) {
        changed = true;
      }
    } else {
      const shouldOverlay = shouldUseOverlay(mmApi);
      if(state.overlayVisible !== shouldOverlay) {
        await setOverlayVisibleImpl(shouldOverlay, {silent: true});
        changed = true;
      }
    }
    if((mode !== 'telegram' || state.isShellHost || state.isolatedShell) && state.lastBounds && typeof mmApi.setBounds === 'function') {
      await mmApi.setBounds(state.lastBounds);
    }
  } else {
    const nextOverlay = shouldUseOverlay();
    if(state.overlayVisible !== nextOverlay) {
      state.overlayVisible = nextOverlay;
      changed = true;
    }
  }
  if(mode === 'telegram') {
    void refreshTelegramAccountsImpl();
  }
  if(changed) {
    emitState();
  }
  return getSnapshot();
}

function setBoundsImpl(rect) {
  if(!rect || typeof rect !== 'object') {
    return;
  }
  const rounded = clampBounds(rect);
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
  if(next === state.bridgeOpen) {
    return next;
  }
  state.bridgeOpen = next;
  const mmApi = getElectronMultimodalApi();
  if(supportsDrawerInset(mmApi)) {
    void syncOverlayAndInsetImpl();
    emitState();
    return next;
  }
  const shouldOverlay = shouldUseOverlay(mmApi);
  if(state.overlayVisible !== shouldOverlay) {
    void setOverlayVisibleImpl(shouldOverlay);
  } else {
    emitState();
  }
  return next;
}

function toggleAccountMenuImpl(force, anchor = null) {
  const next = typeof force === 'boolean' ? force : !state.accountMenuOpen;
  const mmApi = getElectronMultimodalApi();
  if(next === state.accountMenuOpen) {
    if(next && anchor && supportsAccountPopover(mmApi)) {
      void mmApi.setAccountPopover({
        open: true,
        ...(Number.isFinite(Number(anchor.x)) ? {x: Math.round(Number(anchor.x))} : {}),
        ...(Number.isFinite(Number(anchor.y)) ? {y: Math.round(Number(anchor.y))} : {}),
        ...(Number.isFinite(Number(anchor.width)) && Number(anchor.width) > 0 ? {width: Math.round(Number(anchor.width))} : {}),
        ...(Number.isFinite(Number(anchor.height)) && Number(anchor.height) > 0 ? {height: Math.round(Number(anchor.height))} : {})
      });
    }
    return next;
  }
  state.accountMenuOpen = next;
  if(supportsAccountPopover(mmApi)) {
    if(next) {
      const payload = {open: true};
      if(anchor && typeof anchor === 'object') {
        if(Number.isFinite(Number(anchor.x))) payload.x = Math.round(Number(anchor.x));
        if(Number.isFinite(Number(anchor.y))) payload.y = Math.round(Number(anchor.y));
        if(Number.isFinite(Number(anchor.width)) && Number(anchor.width) > 0) payload.width = Math.round(Number(anchor.width));
        if(Number.isFinite(Number(anchor.height)) && Number(anchor.height) > 0) payload.height = Math.round(Number(anchor.height));
      }
      void mmApi.setAccountPopover(payload);
    } else {
      void mmApi.setAccountPopover({open: false});
    }
    emitState();
  } else if(supportsDrawerInset(mmApi)) {
    void syncOverlayAndInsetImpl();
    emitState();
  } else {
    const shouldOverlay = shouldUseOverlay(mmApi);
    if(state.overlayVisible !== shouldOverlay) {
      void setOverlayVisibleImpl(shouldOverlay);
    } else {
      emitState();
    }
  }
  if(next && state.activeMode === 'telegram') {
    void refreshTelegramAccountsImpl();
  }
  return next;
}

function updateAccountPopoverBoundsImpl(rect) {
  if(!rect || typeof rect !== 'object') {
    return;
  }
  const mmApi = getElectronMultimodalApi();
  if(!supportsAccountPopover(mmApi) || !state.accountMenuOpen) {
    return;
  }
  const payload = {open: true};
  if(Number.isFinite(Number(rect.width)) && Number(rect.width) > 0) {
    payload.width = Math.round(Number(rect.width));
  }
  if(Number.isFinite(Number(rect.height)) && Number(rect.height) > 0) {
    payload.height = Math.round(Number(rect.height));
  }
  if(payload.width || payload.height) {
    void mmApi.setAccountPopover(payload);
  }
}

function resolveAccountMode(mode) {
  const targetMode = isValidMode(mode) ? mode : state.activeMode;
  if(!isValidMode(targetMode)) {
    throw new Error(`Unsupported Ugram mode: ${String(mode ?? targetMode)}`);
  }
  return targetMode;
}

function buildModeAccountSummary(modeId) {
  const view = state.views[modeId] || createDefaultView(modeId);
  const base = {
    mode: modeId,
    activeAccountId: view.activeAccountId || (modeId === 'telegram' ? '1' : DEFAULT_ACCOUNT_ID),
    accounts: Array.isArray(view.accounts) ? view.accounts.map((a) => ({...a})) : []
  };
  if(modeId === 'telegram') {
    base.canAddAccount = Boolean(view.canAddAccount);
    base.maxAccounts = Number(view.maxAccounts) || 3;
  }
  return base;
}

function listAccountsImpl(mode) {
  if(mode !== undefined && mode !== null && mode !== '') {
    const targetMode = resolveAccountMode(mode);
    return buildModeAccountSummary(targetMode);
  }

  const result = {};
  for(const modeId of MULTIMODAL_MODE_IDS) {
    result[modeId] = buildModeAccountSummary(modeId);
  }
  return result;
}

async function addAccountImpl(mode, labelOrOptions) {
  const targetMode = resolveAccountMode(mode);
  const options = typeof labelOrOptions === 'string'
    ? {label: labelOrOptions}
    : (labelOrOptions && typeof labelOrOptions === 'object' ? {...labelOrOptions} : {});

  if(targetMode === 'telegram') {
    if((state.isShellHost || state.isPopoverHost) && state.broadcastChannel) {
      return await sendTelegramAccountRpc('tg-account-add', {options});
    }
    const added = await addTelegramAccount(options);
    await refreshTelegramAccountsImpl();
    return added;
  }

  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.addAccount === 'function') {
    const res = await mmApi.addAccount(targetMode, options);
    if(res && typeof res === 'object') {
      applyExternalState(res, {silent: true});
    }
    emitState();
    return res?.account || state.views[targetMode].accounts.find((a) => a.id === state.views[targetMode].activeAccountId);
  }

  const view = state.views[targetMode];
  const existing = Array.isArray(view.accounts) ? view.accounts : [createDefaultAccount(targetMode)];
  const existingIds = new Set(existing.map((a) => a.id));
  let idx = existing.length + 1;
  while(existingIds.has(`acc-${idx}`)) {
    idx += 1;
  }
  const id = `acc-${idx}`;
  let label = `Account ${idx}`;
  if(options.label !== undefined) {
    if(typeof options.label !== 'string' || !options.label.trim()) {
      throw new Error('Account label must be a non-empty string');
    }
    if(options.label.trim().length > MAX_ACCOUNT_LABEL_LENGTH) {
      throw new Error(`Account label must be at most ${MAX_ACCOUNT_LABEL_LENGTH} characters`);
    }
    label = options.label.trim();
  }

  const nextAccount = {
    id,
    label,
    partition: `persist:ugram-${targetMode}-${id}`,
    unreadCount: 0,
    created: true,
    active: true,
    title: MODE_MAP[targetMode].label,
    url: MODE_MAP[targetMode].url
  };
  const nextAccounts = existing.map((a) => ({...a, active: false}));
  nextAccounts.push(nextAccount);
  state.views[targetMode] = {
    ...view,
    activeAccountId: id,
    accounts: nextAccounts
  };
  emitState();
  return {...nextAccount};
}

async function switchAccountImpl(mode, accountId) {
  const targetMode = resolveAccountMode(mode);
  if(targetMode === 'telegram') {
    if((state.isShellHost || state.isPopoverHost) && state.broadcastChannel) {
      return await sendTelegramAccountRpc('tg-account-switch', {accountId});
    }
    const switched = await switchTelegramAccount(accountId);
    await refreshTelegramAccountsImpl();
    return switched;
  }
  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.switchAccount === 'function') {
    const res = await mmApi.switchAccount(targetMode, accountId);
    if(res && typeof res === 'object') {
      applyExternalState(res, {silent: true});
    }
    emitState();
    return res?.account || state.views[targetMode].accounts.find((a) => a.id === state.views[targetMode].activeAccountId);
  }

  const view = state.views[targetMode];
  const existing = Array.isArray(view.accounts) ? view.accounts : [];
  if(!existing.some((a) => a.id === accountId)) {
    throw new Error(`Account not found for ${targetMode}: ${String(accountId)}`);
  }
  const nextAccounts = existing.map((a) => ({...a, active: a.id === accountId}));
  state.views[targetMode] = {
    ...view,
    activeAccountId: accountId,
    accounts: nextAccounts
  };
  emitState();
  return {...nextAccounts.find((a) => a.id === accountId)};
}

async function renameAccountImpl(mode, accountId, label) {
  const targetMode = resolveAccountMode(mode);
  if(targetMode === 'telegram') {
    throw new Error('Telegram accounts cannot be renamed here; edit your Telegram profile name in Settings');
  }
  if(typeof label !== 'string' || !label.trim()) {
    throw new Error('Account label must be a non-empty string');
  }
  const trimmed = label.trim();
  if(trimmed.length > MAX_ACCOUNT_LABEL_LENGTH) {
    throw new Error(`Account label must be at most ${MAX_ACCOUNT_LABEL_LENGTH} characters`);
  }

  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.renameAccount === 'function') {
    const res = await mmApi.renameAccount(targetMode, accountId, trimmed);
    if(res && typeof res === 'object') {
      applyExternalState(res, {silent: true});
    }
    emitState();
    return res?.account || state.views[targetMode].accounts.find((a) => a.id === accountId);
  }

  const view = state.views[targetMode];
  const existing = Array.isArray(view.accounts) ? view.accounts : [];
  if(!existing.some((a) => a.id === accountId)) {
    throw new Error(`Account not found for ${targetMode}: ${String(accountId)}`);
  }
  const nextAccounts = existing.map((a) => (a.id === accountId ? {...a, label: trimmed} : {...a}));
  state.views[targetMode] = {
    ...view,
    accounts: nextAccounts
  };
  emitState();
  return {...nextAccounts.find((a) => a.id === accountId)};
}

async function removeAccountImpl(mode, accountId) {
  const targetMode = resolveAccountMode(mode);
  if(targetMode === 'telegram') {
    throw new Error('Telegram accounts cannot be removed here; log out from Telegram Settings');
  }
  if(accountId === DEFAULT_ACCOUNT_ID) {
    throw new Error('Cannot remove the default account');
  }

  const mmApi = getElectronMultimodalApi();
  if(mmApi && typeof mmApi.removeAccount === 'function') {
    const res = await mmApi.removeAccount(targetMode, accountId);
    if(res && typeof res === 'object') {
      applyExternalState(res, {silent: true});
    }
    emitState();
    return {removedAccountId: accountId};
  }

  const view = state.views[targetMode];
  const existing = Array.isArray(view.accounts) ? view.accounts : [];
  if(!existing.some((a) => a.id === accountId)) {
    throw new Error(`Account not found for ${targetMode}: ${String(accountId)}`);
  }
  const nextActive = view.activeAccountId === accountId ? DEFAULT_ACCOUNT_ID : view.activeAccountId;
  const nextAccounts = existing
    .filter((a) => a.id !== accountId)
    .map((a) => ({...a, active: a.id === nextActive}));
  state.views[targetMode] = {
    ...view,
    activeAccountId: nextActive,
    accounts: nextAccounts
  };
  emitState();
  return {removedAccountId: accountId};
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
  const helpers = getSafeElectronHelpers();
  if(helpers && typeof helpers.openExternal === 'function') {
    helpers.openExternal(targetUrl);
    return;
  }
  openCompanionWindowImpl(targetMode, targetUrl);
}

function showToastImpl(message, kind = 'info', duration = 3200) {
  if(state.isPopoverHost && message && state.broadcastChannel) {
    try {
      state.broadcastChannel.postMessage({type: 'shell-toast', message: String(message), kind, duration});
    } catch(err) {
      // Ignore broadcast errors
    }
  }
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
  if(state.bridgeHistory.length) {
    state.bridgeHistory = [];
    state.bridgeHistoryVersion += 1;
    emitState();
  }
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
      if(state.isShellHost && state.broadcastChannel) {
        try {
          state.broadcastChannel.postMessage({type: 'deliver-telegram', item: deliveryItem});
        } catch(err) {
          emitIncoming(deliveryItem);
        }
      } else {
        emitIncoming(deliveryItem);
      }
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

async function getAutomationStateImpl() {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const remote = await automationApi.getState();
    applyAutomationState(remote);
    return cloneAutomationState(state.automationState);
  }
  state.automationState = loadLocalAutomationState();
  emitState();
  return cloneAutomationState(state.automationState);
}

async function saveAutomationRuleImpl(ruleInput, options = {}) {
  const silent = Boolean(options?.silent);
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const res = await automationApi.saveRule(ruleInput);
    if(res?.state) {
      applyAutomationState(res.state);
    } else {
      await getAutomationStateImpl();
    }
    if(!silent) {
      showToastImpl(`Saved automation "${res?.rule?.name || ruleInput?.name || 'Rule'}"`);
    }
    return res;
  }

  const next = cloneAutomationState(state.automationState);
  const existingIdx = ruleInput?.id ? next.rules.findIndex((r) => r.id === ruleInput.id) : -1;
  const nowTs = Date.now();
  const normalized = normalizeAutomationRule({
    ...ruleInput,
    id: ruleInput?.id || `rule_${nowTs}_${Math.random().toString(36).slice(2, 8)}`
  });
  normalized.createdAt = existingIdx !== -1 ? (next.rules[existingIdx].createdAt || nowTs) : nowTs;
  normalized.updatedAt = nowTs;
  if(existingIdx !== -1) {
    next.rules[existingIdx] = normalized;
  } else {
    next.rules.unshift(normalized);
  }
  saveLocalAutomationState(next);
  applyAutomationState(next);
  if(!silent) {
    showToastImpl(`Saved automation "${normalized.name}"`);
  }
  return {rule: normalized, state: cloneAutomationState(state.automationState)};
}

async function deleteAutomationRuleImpl(ruleId) {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const res = await automationApi.deleteRule(ruleId);
    if(res?.state) {
      applyAutomationState(res.state);
    } else {
      await getAutomationStateImpl();
    }
    showToastImpl('Deleted automation');
    return res;
  }

  const next = cloneAutomationState(state.automationState);
  next.rules = next.rules.filter((r) => r.id !== ruleId);
  saveLocalAutomationState(next);
  applyAutomationState(next);
  showToastImpl('Deleted automation');
  return {deletedId: ruleId, state: cloneAutomationState(state.automationState)};
}

async function toggleAutomationRuleImpl(ruleId, enabled) {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const res = await automationApi.toggleRule(ruleId, enabled);
    if(res?.state) {
      applyAutomationState(res.state);
    } else {
      await getAutomationStateImpl();
    }
    return res;
  }

  const next = cloneAutomationState(state.automationState);
  const rule = next.rules.find((r) => r.id === ruleId);
  if(!rule) {
    throw new Error(`Automation rule not found: ${String(ruleId)}`);
  }
  rule.enabled = typeof enabled === 'boolean' ? enabled : !rule.enabled;
  rule.updatedAt = Date.now();
  saveLocalAutomationState(next);
  applyAutomationState(next);
  return {rule, state: cloneAutomationState(state.automationState)};
}

async function setAutomationMasterEnabledImpl(enabled) {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const nextState = await automationApi.setMasterEnabled(Boolean(enabled));
    applyAutomationState(nextState);
    showToastImpl(enabled ? 'Automations enabled' : 'Automations paused');
    return cloneAutomationState(state.automationState);
  }

  const next = cloneAutomationState(state.automationState);
  next.masterEnabled = Boolean(enabled);
  saveLocalAutomationState(next);
  applyAutomationState(next);
  showToastImpl(enabled ? 'Automations enabled' : 'Automations paused');
  return cloneAutomationState(state.automationState);
}

async function testAutomationRuleImpl(ruleId, sampleEvent) {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const res = await automationApi.testRule(ruleId, sampleEvent);
    if(res?.state) {
      applyAutomationState(res.state);
    }
    const status = res?.run?.status || 'done';
    showToastImpl(
      status === 'failed'
        ? `Automation test failed: ${res?.run?.error || 'error'}`
        : (status === 'waiting_reply' ? 'Test sent to chat — waiting for reply' : 'Automation test completed'),
      status === 'failed' ? 'error' : 'info'
    );
    return res;
  }

  const next = cloneAutomationState(state.automationState);
  const rule = next.rules.find((r) => r.id === ruleId);
  if(!rule) {
    throw new Error(`Automation rule not found: ${String(ruleId)}`);
  }
  const run = {
    id: `run_${Date.now()}`,
    ruleId: rule.id,
    ruleName: rule.name,
    triggerType: rule.trigger?.type || 'manual.bridge',
    source: 'test',
    url: sampleEvent?.url || 'https://x.com/ugram_demo/status/1',
    summary: 'Simulated browser test run',
    status: 'succeeded',
    isTest: true,
    steps: [],
    error: null,
    startedAt: Date.now(),
    finishedAt: Date.now()
  };
  next.runs.unshift(run);
  rule.stats.triggered += 1;
  rule.stats.succeeded += 1;
  rule.stats.lastRunAt = Date.now();
  saveLocalAutomationState(next);
  applyAutomationState(next);
  showToastImpl('Simulated automation test succeeded');
  return {run, state: cloneAutomationState(state.automationState)};
}

async function clearAutomationRunsImpl() {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const nextState = await automationApi.clearRuns();
    applyAutomationState(nextState);
    return cloneAutomationState(state.automationState);
  }

  const next = cloneAutomationState(state.automationState);
  next.runs = [];
  saveLocalAutomationState(next);
  applyAutomationState(next);
  return cloneAutomationState(state.automationState);
}

async function deleteAutomationRunImpl(runId) {
  const automationApi = getElectronAutomationApi();
  if(automationApi && typeof automationApi.deleteRun === 'function') {
    const res = await automationApi.deleteRun(runId);
    if(res?.state) {
      applyAutomationState(res.state);
    } else {
      await getAutomationStateImpl();
    }
    return res;
  }

  const next = cloneAutomationState(state.automationState);
  next.runs = next.runs.filter((r) => r.id !== runId);
  saveLocalAutomationState(next);
  applyAutomationState(next);
  return {deletedId: runId, state: cloneAutomationState(state.automationState)};
}

async function pruneAutomationRunsImpl(options = {}) {
  const automationApi = getElectronAutomationApi();
  if(automationApi && typeof automationApi.pruneRuns === 'function') {
    const res = await automationApi.pruneRuns(options);
    if(res?.state) {
      applyAutomationState(res.state);
    } else {
      await getAutomationStateImpl();
    }
    return res;
  }

  const next = cloneAutomationState(state.automationState);
  const keep = Number.isFinite(Number(options?.keepCount)) ? Math.max(0, Math.floor(Number(options.keepCount))) : 5;
  let keptFinished = 0;
  let removedCount = 0;
  const filtered = [];
  for(const run of next.runs) {
    if(run.status === 'waiting_reply' || run.status === 'running') {
      filtered.push(run);
    } else if(keptFinished < keep) {
      keptFinished += 1;
      filtered.push(run);
    } else {
      removedCount += 1;
    }
  }
  next.runs = filtered;
  saveLocalAutomationState(next);
  applyAutomationState(next);
  return {removedCount, state: cloneAutomationState(state.automationState)};
}

async function cancelAutomationPendingJobImpl(jobId) {
  const automationApi = getElectronAutomationApi();
  if(automationApi && typeof automationApi.cancelPendingJob === 'function') {
    const res = await automationApi.cancelPendingJob(jobId);
    if(res?.state) {
      applyAutomationState(res.state);
    } else {
      await getAutomationStateImpl();
    }
    showToastImpl('Cancelled waiting job');
    return res;
  }

  const next = cloneAutomationState(state.automationState);
  const job = next.pendingJobs.find((j) => j.id === jobId);
  next.pendingJobs = next.pendingJobs.filter((j) => j.id !== jobId);
  if(job?.runId) {
    const run = next.runs.find((r) => r.id === job.runId);
    if(run && (run.status === 'waiting_reply' || run.status === 'running')) {
      run.status = 'cancelled';
      run.finishedAt = Date.now();
    }
  }
  saveLocalAutomationState(next);
  applyAutomationState(next);
  showToastImpl('Cancelled waiting job');
  return {cancelledId: jobId, state: cloneAutomationState(state.automationState)};
}

async function openAutomationChatImpl(peerId, msgId = null) {
  if(peerId === null || peerId === undefined || peerId === '') {
    throw new Error('Missing peerId to open Telegram chat');
  }
  const automationApi = getElectronAutomationApi();
  if(automationApi && typeof automationApi.openChat === 'function') {
    return await automationApi.openChat(peerId, msgId ?? null);
  }
  if(state.activeMode !== 'telegram') {
    await switchModeImpl('telegram');
  }
  return await openTelegramChat({peerId, msgId: msgId ?? null});
}

async function clearAutomationSeenImpl(ruleId) {
  const automationApi = getElectronAutomationApi();
  if(automationApi) {
    const nextState = await automationApi.clearSeen(ruleId);
    applyAutomationState(nextState);
    showToastImpl('Cleared deduplication history');
    return cloneAutomationState(state.automationState);
  }

  const next = cloneAutomationState(state.automationState);
  next.seenCount = 0;
  saveLocalAutomationState(next);
  applyAutomationState(next);
  showToastImpl('Cleared deduplication history');
  return cloneAutomationState(state.automationState);
}

async function listTelegramPeersImpl() {
  const automationApi = getElectronAutomationApi();
  if(automationApi && typeof automationApi.listTelegramPeers === 'function') {
    const res = await automationApi.listTelegramPeers();
    const peers = Array.isArray(res?.peers) ? res.peers : [];
    state.telegramPeers = peers.map((p) => ({...p}));
    emitState();
    return {peers: state.telegramPeers.map((p) => ({...p})), error: res?.error || null};
  }

  try {
    const peers = await listCachedTelegramPeers();
    state.telegramPeers = peers.map((p) => ({...p}));
    emitState();
    return {peers: state.telegramPeers.map((p) => ({...p})), error: null};
  } catch(err) {
    return {peers: [], error: err?.message || 'Unable to load Telegram chats'};
  }
}

async function triggerManualAutomationImpl(event = {}) {
  const automationApi = getElectronAutomationApi();
  if(automationApi && typeof automationApi.triggerManual === 'function') {
    const res = await automationApi.triggerManual(event);
    if(res?.state) {
      applyAutomationState(res.state);
    }
    return res;
  }
  return {runs: [], state: cloneAutomationState(state.automationState)};
}

function resetForTestsImpl() {
  cleanupElectronBindings();
  cleanupBroadcastChannel();
  cleanupKeyboardListener();
  destroyTelegramAutomationRuntime();
  if(state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  state.activeMode = 'telegram';
  state.isElectronMultimodal = false;
  state.isShellHost = false;
  state.isPopoverHost = false;
  state.isEmbeddedTelegram = false;
  state.isolatedShell = false;
  state.views = createDefaultViews();
  state.overlayVisible = false;
  state.drawerWidth = DEFAULT_DRAWER_WIDTH;
  state.drawerRightInset = 0;
  state.bridgeOpen = false;
  state.accountMenuOpen = false;
  state.bridgeHistory = [];
  state.bridgeHistoryVersion = 0;
  state.automationState = createEmptyAutomationState();
  state.telegramPeers = [];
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
  setDrawerWidth: (...args) => setDrawerWidthImpl(...args),
  toggleBridge: (...args) => toggleBridgeImpl(...args),
  openBridge: () => toggleBridgeImpl(true),
  closeBridge: () => toggleBridgeImpl(false),
  toggleAccountMenu: (...args) => toggleAccountMenuImpl(...args),
  openAccountMenu: (anchor) => toggleAccountMenuImpl(true, anchor),
  closeAccountMenu: () => toggleAccountMenuImpl(false),
  updateAccountPopoverBounds: (...args) => updateAccountPopoverBoundsImpl(...args),
  listAccounts: (...args) => listAccountsImpl(...args),
  refreshTelegramAccounts: (...args) => refreshTelegramAccountsImpl(...args),
  addAccount: (...args) => addAccountImpl(...args),
  switchAccount: (...args) => switchAccountImpl(...args),
  renameAccount: (...args) => renameAccountImpl(...args),
  removeAccount: (...args) => removeAccountImpl(...args),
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
  getAutomationState: (...args) => getAutomationStateImpl(...args),
  saveAutomationRule: (...args) => saveAutomationRuleImpl(...args),
  deleteAutomationRule: (...args) => deleteAutomationRuleImpl(...args),
  toggleAutomationRule: (...args) => toggleAutomationRuleImpl(...args),
  setAutomationMasterEnabled: (...args) => setAutomationMasterEnabledImpl(...args),
  testAutomationRule: (...args) => testAutomationRuleImpl(...args),
  clearAutomationRuns: (...args) => clearAutomationRunsImpl(...args),
  deleteAutomationRun: (...args) => deleteAutomationRunImpl(...args),
  pruneAutomationRuns: (...args) => pruneAutomationRunsImpl(...args),
  cancelAutomationPendingJob: (...args) => cancelAutomationPendingJobImpl(...args),
  openAutomationChat: (...args) => openAutomationChatImpl(...args),
  clearAutomationSeen: (...args) => clearAutomationSeenImpl(...args),
  listTelegramPeers: (...args) => listTelegramPeersImpl(...args),
  triggerManualAutomation: (...args) => triggerManualAutomationImpl(...args),
  createAutomationRuleFromTemplate: (...args) => createRuleFromTemplate(...args),
  resetForTests: () => resetForTestsImpl()
};

export default multimodalController;

if(import.meta.hot) {
  import.meta.hot.accept();
}
