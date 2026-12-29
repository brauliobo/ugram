import {getCurrentAccountFromURL} from '@lib/accounts/getCurrentAccountFromURL';
import {
  BRIDGE_CHANNEL_NAME,
  getElectronBridgeApi,
  MULTIMODAL_MODE_IDS
} from '@/ugram/multimodal/constants';
import {
  addTelegramAccount,
  listTelegramAccounts,
  switchTelegramAccount
} from '@/ugram/multimodal/telegramAccounts';
import {
  applyTelegramAccountsSummary,
  emitIncoming,
  emitState,
  postBroadcast,
  state,
  upsertHistoryItem
} from '@/ugram/multimodal/controller/state';

export function cleanupElectronBindings() {
  while(state.electronUnsubs.length) {
    const unsub = state.electronUnsubs.pop();
    try {
      if(typeof unsub === 'function') {
        unsub();
      }
    } catch(_err) {}
  }
}

export function cleanupBroadcastChannel() {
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
    } catch(_err) {}
    state.broadcastChannel = null;
  }
}

export function cleanupKeyboardListener() {
  if(state.keydownHandler && typeof window !== 'undefined') {
    window.removeEventListener('keydown', state.keydownHandler, true);
    state.keydownHandler = null;
  }
}

export function sendTelegramAccountRpc(type, payload = {}, timeoutMs = 2500) {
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

function respondTelegramAccountAction(channel, requestId, promise, fallbackError) {
  void promise.then((result) => {
    try {
      channel.postMessage({type: 'tg-account-action-result', requestId, result});
    } catch(_err) {}
  }, (err) => {
    try {
      channel.postMessage({
        type: 'tg-account-action-result',
        requestId,
        error: err?.message || fallbackError
      });
    } catch(_postErr) {}
  });
}

function isActiveEmbeddedTelegramView() {
  if(!state.isEmbeddedTelegram) {
    return false;
  }
  const activeAccountId = state.views?.telegram?.activeAccountId;
  if(!activeAccountId || typeof window === 'undefined' || !window.location?.href) {
    return true;
  }
  try {
    const ownAccountNumber = getCurrentAccountFromURL(window.location.href);
    return String(ownAccountNumber) === String(activeAccountId);
  } catch(_err) {
    return true;
  }
}

export function setupBroadcastChannel({toggleBridge, showToast}) {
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
        if(isActiveEmbeddedTelegramView()) {
          emitIncoming(msg.item);
        }
        return;
      }

      if(msg.type === 'toggle-bridge') {
        if(state.isShellHost) {
          toggleBridge();
        }
        return;
      }

      if(msg.type === 'shell-toast' && msg.message) {
        if(state.isShellHost) {
          showToast(msg.message, msg.kind, msg.duration);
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
        if(isActiveEmbeddedTelegramView()) {
          void listTelegramAccounts().then((summary) => {
            applyTelegramAccountsSummary(summary, {silent: true});
            try {
              channel.postMessage({type: 'tg-accounts-snapshot', summary});
            } catch(_err) {}
          }).catch(() => {});
        }
        return;
      }

      if(msg.type === 'tg-account-switch' && msg.requestId) {
        if(isActiveEmbeddedTelegramView()) {
          respondTelegramAccountAction(
            channel,
            msg.requestId,
            switchTelegramAccount(msg.accountId, msg.options),
            'Failed to switch Telegram account'
          );
        }
        return;
      }

      if(msg.type === 'tg-account-add' && msg.requestId) {
        if(isActiveEmbeddedTelegramView()) {
          respondTelegramAccountAction(
            channel,
            msg.requestId,
            addTelegramAccount(msg.options),
            'Failed to add Telegram account'
          );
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
  } catch(_err) {
    state.broadcastChannel = null;
  }
}

export function bindKeyboardShortcuts({switchMode, toggleBridge}) {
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
        void switchMode(modeId);
        return;
      }
    }
    if(event.shiftKey && typeof event.key === 'string' && event.key.toLowerCase() === 'b') {
      event.preventDefault();
      if(state.isEmbeddedTelegram && postBroadcast({type: 'toggle-bridge'})) {
        return;
      }
      toggleBridge();
    }
  };
  window.addEventListener('keydown', onKeyDown, true);
  state.keydownHandler = onKeyDown;
}
