import deepEqual from '@helpers/object/deepEqual';
import {
  DEFAULT_DRAWER_WIDTH,
  getElectronMultimodalApi,
  isValidMode,
  MAX_BRIDGE_HISTORY,
  MODE_MAP,
  MULTIMODAL_MODE_IDS,
  MULTIMODAL_MODES,
  normalizeSharePayload as normalizeSharePayloadBase
} from '@/ugram/multimodal/constants';
import {createEmptyAutomationState} from '@/ugram/multimodal/automationTemplates';

export const MULTIMODAL_STATE_KEY = Symbol.for('ugram.multimodal.state');
export const AUTOMATION_STORAGE_KEY = 'ugram-automations-v1';
export const DEFAULT_ACCOUNT_ID = 'default';
export const DEFAULT_ACCOUNT_LABEL = 'Account 1';
export const MAX_ACCOUNT_LABEL_LENGTH = 40;

export function createDefaultAccount(modeId) {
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

export function createDefaultTelegramAccount() {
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

export function createDefaultView(modeId) {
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

export function createDefaultViews() {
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

export const state = globalThis[MULTIMODAL_STATE_KEY] || (globalThis[MULTIMODAL_STATE_KEY] = createInitialState());

export function ensureStateShape() {
  if(typeof state.bridgeHistoryVersion !== 'number') state.bridgeHistoryVersion = 0;
  if(typeof state.accountMenuOpen !== 'boolean') state.accountMenuOpen = false;
  if(typeof state.isShellHost !== 'boolean') state.isShellHost = false;
  if(typeof state.isPopoverHost !== 'boolean') state.isPopoverHost = false;
  if(typeof state.isEmbeddedTelegram !== 'boolean') state.isEmbeddedTelegram = false;
  if(typeof state.isolatedShell !== 'boolean') state.isolatedShell = false;
  if(!(state.pendingAccountRequests instanceof Map)) state.pendingAccountRequests = new Map();
  if(typeof state.accountRequestSeq !== 'number') state.accountRequestSeq = 0;
  if(typeof state.drawerWidth !== 'number' || !Number.isFinite(state.drawerWidth) || state.drawerWidth <= 0) {
    state.drawerWidth = DEFAULT_DRAWER_WIDTH;
  }
  if(typeof state.drawerRightInset !== 'number' || !Number.isFinite(state.drawerRightInset)) {
    state.drawerRightInset = 0;
  }
  if(!state.automationState || typeof state.automationState !== 'object') {
    state.automationState = createEmptyAutomationState();
  }
  if(!Array.isArray(state.telegramPeers)) state.telegramPeers = [];

  for(const modeId of MULTIMODAL_MODE_IDS) {
    if(!state.views[modeId]) {
      state.views[modeId] = createDefaultView(modeId);
    } else if(modeId === 'telegram') {
      if(!state.views[modeId].activeAccountId) state.views[modeId].activeAccountId = '1';
      if(!Array.isArray(state.views[modeId].accounts) || !state.views[modeId].accounts.length) {
        state.views[modeId].accounts = [createDefaultTelegramAccount()];
      }
      if(typeof state.views[modeId].canAddAccount !== 'boolean') state.views[modeId].canAddAccount = true;
      if(typeof state.views[modeId].maxAccounts !== 'number') state.views[modeId].maxAccounts = 3;
    } else {
      if(!state.views[modeId].activeAccountId) state.views[modeId].activeAccountId = DEFAULT_ACCOUNT_ID;
      if(!Array.isArray(state.views[modeId].accounts) || !state.views[modeId].accounts.length) {
        state.views[modeId].accounts = [createDefaultAccount(modeId)];
      }
    }
  }
}

export function normalizeSharePayload(payload = {}) {
  return normalizeSharePayloadBase(payload, state.activeMode || 'telegram');
}

export function postBroadcast(message) {
  if(!state.broadcastChannel) {
    return false;
  }
  try {
    state.broadcastChannel.postMessage(message);
    return true;
  } catch(_err) {
    return false;
  }
}

function cloneSingleView(view) {
  return {
    ...view,
    ...(Array.isArray(view?.accounts) ? {accounts: view.accounts.map((a) => ({...a}))} : {})
  };
}

export function cloneViews(views) {
  return MULTIMODAL_MODE_IDS.reduce((acc, modeId) => {
    acc[modeId] = cloneSingleView(views[modeId]);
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

export function shallowEqualObject(a, b) {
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

export function supportsDrawerInset(mmApi) {
  return Boolean(mmApi && typeof mmApi.setDrawerInset === 'function');
}

export function supportsAccountPopover(mmApi) {
  return Boolean(mmApi && typeof mmApi.setAccountPopover === 'function');
}

export function resolveDrawerWidth() {
  if(typeof document !== 'undefined') {
    const drawerEl = document.getElementById('ugram-bridge-drawer');
    const measured = drawerEl ? Math.round(drawerEl.offsetWidth || 0) : 0;
    if(measured >= 240 && measured <= 720) {
      return measured;
    }
  }
  return Math.max(240, Math.round(Number(state.drawerWidth) || DEFAULT_DRAWER_WIDTH));
}

export function shouldUseOverlay(mmApi = getElectronMultimodalApi()) {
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

export function cloneAutomationState(source) {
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

export function loadLocalAutomationState() {
  if(typeof localStorage === 'undefined') {
    return createEmptyAutomationState();
  }
  try {
    const raw = localStorage.getItem(AUTOMATION_STORAGE_KEY);
    if(!raw) {
      return createEmptyAutomationState();
    }
    return cloneAutomationState(JSON.parse(raw));
  } catch(_err) {
    return createEmptyAutomationState();
  }
}

export function saveLocalAutomationState(nextState) {
  if(typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(AUTOMATION_STORAGE_KEY, JSON.stringify(nextState));
  } catch(_err) {}
}

let cachedViews = null;
let cachedBridgeHistory = null;
let cachedBridgeHistorySource = null;
let cachedBridgeHistoryVersion = -1;
let cachedBridgeHistoryLength = -1;
let cachedAutomationState = null;
let cachedAutomationStateSource = null;
let cachedTelegramPeers = null;
let cachedTelegramPeersSource = null;
let cachedTelegramPeersLength = -1;
let cachedLastToast = null;
let cachedLastToastSource = null;

function getSharedViews(views) {
  if(!cachedViews) {
    cachedViews = cloneViews(views);
    return cachedViews;
  }
  let changed = false;
  let nextViews = cachedViews;
  for(const modeId of MULTIMODAL_MODE_IDS) {
    const currentView = views[modeId];
    if(!shallowEqualObject(cachedViews[modeId], currentView)) {
      if(!changed) {
        nextViews = {...cachedViews};
        changed = true;
      }
      nextViews[modeId] = cloneSingleView(currentView);
    }
  }
  if(changed) {
    cachedViews = nextViews;
  }
  return cachedViews;
}

function getSharedBridgeHistory() {
  if(
    cachedBridgeHistory &&
    cachedBridgeHistorySource === state.bridgeHistory &&
    cachedBridgeHistoryVersion === state.bridgeHistoryVersion &&
    cachedBridgeHistoryLength === state.bridgeHistory.length
  ) {
    return cachedBridgeHistory;
  }
  cachedBridgeHistorySource = state.bridgeHistory;
  cachedBridgeHistoryVersion = state.bridgeHistoryVersion;
  cachedBridgeHistoryLength = state.bridgeHistory.length;
  cachedBridgeHistory = state.bridgeHistory.slice();
  return cachedBridgeHistory;
}

function getSharedAutomationState() {
  if(cachedAutomationState && cachedAutomationStateSource === state.automationState) {
    return cachedAutomationState;
  }
  cachedAutomationStateSource = state.automationState;
  cachedAutomationState = cloneAutomationState(state.automationState);
  return cachedAutomationState;
}

function getSharedTelegramPeers() {
  if(
    cachedTelegramPeers &&
    cachedTelegramPeersSource === state.telegramPeers &&
    cachedTelegramPeersLength === state.telegramPeers.length
  ) {
    return cachedTelegramPeers;
  }
  cachedTelegramPeersSource = state.telegramPeers;
  cachedTelegramPeersLength = state.telegramPeers.length;
  cachedTelegramPeers = state.telegramPeers.map((p) => ({...p}));
  return cachedTelegramPeers;
}

function getSharedLastToast() {
  if(cachedLastToastSource === state.lastToast) {
    return cachedLastToast;
  }
  cachedLastToastSource = state.lastToast;
  cachedLastToast = state.lastToast ? {...state.lastToast} : null;
  return cachedLastToast;
}

export function getSnapshot() {
  return {
    activeMode: state.activeMode,
    isElectronMultimodal: state.isElectronMultimodal,
    isShellHost: state.isShellHost,
    isPopoverHost: state.isPopoverHost,
    isEmbeddedTelegram: state.isEmbeddedTelegram,
    isolatedShell: state.isolatedShell,
    views: getSharedViews(state.views),
    overlayVisible: state.overlayVisible,
    drawerWidth: state.drawerWidth,
    drawerRightInset: state.drawerRightInset,
    bridgeOpen: state.bridgeOpen,
    accountMenuOpen: state.accountMenuOpen,
    bridgeHistory: getSharedBridgeHistory(),
    bridgeHistoryVersion: state.bridgeHistoryVersion,
    automationState: getSharedAutomationState(),
    telegramPeers: getSharedTelegramPeers(),
    lastToast: getSharedLastToast(),
    modes: MULTIMODAL_MODES,
    hmrRevision: state.hmrRevision
  };
}

export function emitState() {
  const snapshot = getSnapshot();
  state.listeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch(err) {
      console.error('[ugram-multimodal] state listener failed', err);
    }
  });
}

export function emitIncoming(item) {
  state.incomingListeners.forEach((listener) => {
    try {
      listener(item);
    } catch(err) {
      console.error('[ugram-multimodal] incoming listener failed', err);
    }
  });
}

export function applyAutomationState(nextState, {silent = false} = {}) {
  if(!nextState || typeof nextState !== 'object') {
    return false;
  }
  const cloned = cloneAutomationState(nextState);
  if(deepEqual(state.automationState, cloned)) {
    return false;
  }
  state.automationState = cloned;
  if(!silent) {
    emitState();
  }
  return true;
}

export function applyExternalState(remoteState, {silent = false} = {}) {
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
        const prevView = state.views[modeId];
        const remoteView = remoteState.views[modeId];
        const nextView = {
          ...prevView,
          ...remoteView
        };
        if(
          modeId === 'telegram' &&
          remoteView.activeAccountId &&
          !Array.isArray(remoteView.accounts) &&
          Array.isArray(prevView?.accounts)
        ) {
          const activeId = String(remoteView.activeAccountId);
          nextView.activeAccountId = activeId;
          nextView.accounts = prevView.accounts.map((acc) => ({
            ...acc,
            active: String(acc.id) === activeId
          }));
        }
        if(!shallowEqualObject(prevView, nextView)) {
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

export function upsertHistoryItem(item) {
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

export function replaceHistory(items) {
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

export function applyTelegramAccountsSummary(summary, {silent = false} = {}) {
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
