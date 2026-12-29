import {
  buildShareIntentUrl,
  composeShareText,
  DEFAULT_DRAWER_WIDTH,
  getElectronAutomationApi,
  getElectronBridgeApi,
  getElectronMultimodalApi,
  getModeMeta,
  isValidMode,
  MAX_BRIDGE_HISTORY,
  MULTIMODAL_MODE_IDS,
  MULTIMODAL_MODES
} from '@/ugram/multimodal/constants';
import {
  createEmptyAutomationState,
  createRuleFromTemplate
} from '@/ugram/multimodal/automationTemplates';
import {
  destroyTelegramAutomationRuntime,
  initTelegramAutomationRuntime
} from '@/ugram/multimodal/telegramAutomationRuntime';
import {
  applyAutomationState,
  applyExternalState,
  createDefaultViews,
  emitIncoming,
  emitState,
  ensureStateShape,
  getSnapshot,
  loadLocalAutomationState,
  normalizeSharePayload,
  postBroadcast,
  replaceHistory,
  state,
  upsertHistoryItem
} from '@/ugram/multimodal/controller/state';
import {
  bindKeyboardShortcuts,
  cleanupBroadcastChannel,
  cleanupElectronBindings,
  cleanupKeyboardListener,
  setupBroadcastChannel
} from '@/ugram/multimodal/controller/broadcast';
import {
  addAccountImpl,
  listAccountsImpl,
  refreshTelegramAccountsImpl,
  removeAccountImpl,
  renameAccountImpl,
  switchAccountImpl,
  toggleAccountMenuImpl,
  updateAccountPopoverBoundsImpl
} from '@/ugram/multimodal/controller/accounts';
import {
  goBackImpl,
  goForwardImpl,
  navigateImpl,
  openCompanionWindowImpl,
  openExternalViewImpl,
  reloadImpl,
  setBoundsImpl,
  setDrawerWidthImpl,
  setOverlayVisibleImpl,
  showToastImpl,
  switchModeImpl,
  syncOverlayAndInsetImpl,
  toggleBridgeImpl
} from '@/ugram/multimodal/controller/navigation';
import {
  clearHistoryImpl,
  deliverImpl,
  getHistoryImpl,
  onIncomingShareImpl,
  shareImpl,
  subscribeImpl
} from '@/ugram/multimodal/controller/bridge';
import {
  cancelAutomationPendingJobImpl,
  clearAutomationRunsImpl,
  clearAutomationSeenImpl,
  deleteAutomationRuleImpl,
  deleteAutomationRunImpl,
  getAutomationStateImpl,
  listTelegramPeersImpl,
  openAutomationChatImpl,
  pruneAutomationRunsImpl,
  saveAutomationRuleImpl,
  setAutomationMasterEnabledImpl,
  testAutomationRuleImpl,
  toggleAutomationRuleImpl,
  triggerManualAutomationImpl
} from '@/ugram/multimodal/controller/automations';

export {
  buildShareIntentUrl,
  composeShareText,
  getElectronAutomationApi,
  getElectronBridgeApi,
  getElectronMultimodalApi,
  getModeMeta,
  isValidMode,
  MULTIMODAL_MODE_IDS,
  MULTIMODAL_MODES,
  normalizeSharePayload
};

state.hmrRevision = (state.hmrRevision || 0) + 1;
ensureStateShape();

async function initImpl(options = {}) {
  const mmApi = getElectronMultimodalApi();
  const bridgeApi = getElectronBridgeApi();
  const automationApi = getElectronAutomationApi();
  state.isElectronMultimodal = Boolean(mmApi);
  if(typeof options?.shellHost === 'boolean') state.isShellHost = options.shellHost;
  if(typeof options?.popoverHost === 'boolean') state.isPopoverHost = options.popoverHost;
  if(typeof options?.embeddedTelegram === 'boolean') {
    state.isEmbeddedTelegram = options.embeddedTelegram;
  } else if(mmApi?.isEmbeddedTelegramView) {
    state.isEmbeddedTelegram = true;
  }

  cleanupElectronBindings();
  setupBroadcastChannel({toggleBridge: toggleBridgeImpl, showToast: showToastImpl});

  if(mmApi) {
    if(typeof mmApi.onStateChange === 'function') {
      const unsub = mmApi.onStateChange((nextState) => applyExternalState(nextState));
      if(typeof unsub === 'function') state.electronUnsubs.push(unsub);
    }
    try {
      applyExternalState(await mmApi.getState());
    } catch(err) {
      console.error('[ugram-multimodal] failed to load initial Electron state', err);
    }
  }

  if(bridgeApi) {
    if(typeof bridgeApi.onIncoming === 'function') {
      const unsub = bridgeApi.onIncoming((item) => {
        const normalized = upsertHistoryItem(item);
        emitState();
        if(state.isShellHost && postBroadcast({type: 'deliver-telegram', item: normalized})) {
          return;
        }
        emitIncoming(normalized);
      });
      if(typeof unsub === 'function') state.electronUnsubs.push(unsub);
    }
    if(typeof bridgeApi.onUpdate === 'function') {
      const unsub = bridgeApi.onUpdate((payload) => {
        replaceHistory(Array.isArray(payload) ? payload : payload?.history);
      });
      if(typeof unsub === 'function') state.electronUnsubs.push(unsub);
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
      const unsub = automationApi.onStateChange((nextAutomation) => applyAutomationState(nextAutomation));
      if(typeof unsub === 'function') state.electronUnsubs.push(unsub);
    }
    try {
      applyAutomationState(await automationApi.getState(), {silent: true});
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
    bindKeyboardShortcuts({switchMode: switchModeImpl, toggleBridge: toggleBridgeImpl});
  }
  state.initialized = true;
  emitState();
  void refreshTelegramAccountsImpl();
  return getSnapshot();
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
  toggleAccountMenu: (force, anchor = null) => toggleAccountMenuImpl(force, anchor, {
    syncOverlayAndInset: syncOverlayAndInsetImpl,
    setOverlayVisible: setOverlayVisibleImpl
  }),
  openAccountMenu: (anchor) => toggleAccountMenuImpl(true, anchor, {
    syncOverlayAndInset: syncOverlayAndInsetImpl,
    setOverlayVisible: setOverlayVisibleImpl
  }),
  closeAccountMenu: () => toggleAccountMenuImpl(false, null, {
    syncOverlayAndInset: syncOverlayAndInsetImpl,
    setOverlayVisible: setOverlayVisibleImpl
  }),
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
