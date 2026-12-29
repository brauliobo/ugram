import {
  buildShareIntentUrl,
  getElectronBridgeApi,
  getModeMeta,
  isValidMode
} from '@/ugram/multimodal/constants';
import {
  emitIncoming,
  emitState,
  normalizeSharePayload,
  postBroadcast,
  replaceHistory,
  state,
  upsertHistoryItem
} from '@/ugram/multimodal/controller/state';
import {
  openCompanionWindowImpl,
  showToastImpl,
  switchModeImpl,
  toggleBridgeImpl
} from '@/ugram/multimodal/controller/navigation';

export async function shareImpl(payload) {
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
  postBroadcast({type: 'share', item: saved});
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

export async function getHistoryImpl(limit) {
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

export async function clearHistoryImpl() {
  const bridgeApi = getElectronBridgeApi();
  if(bridgeApi && typeof bridgeApi.clearHistory === 'function') {
    await bridgeApi.clearHistory();
  } else {
    postBroadcast({type: 'clear'});
  }
  if(state.bridgeHistory.length) {
    state.bridgeHistory = [];
    state.bridgeHistoryVersion += 1;
    emitState();
  }
}

export async function deliverImpl(id, target, opts = {}) {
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
      if(!(state.isShellHost && postBroadcast({type: 'deliver-telegram', item: deliveryItem}))) {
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

export function subscribeImpl(listener) {
  if(typeof listener !== 'function') {
    return () => {};
  }
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

export function onIncomingShareImpl(listener) {
  if(typeof listener !== 'function') {
    return () => {};
  }
  state.incomingListeners.add(listener);
  return () => {
    state.incomingListeners.delete(listener);
  };
}
