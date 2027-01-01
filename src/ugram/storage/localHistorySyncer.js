import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import idleController from '@helpers/idleController';
import userPreferences from '@lib/userPreferences';
import useHeavyAnimationCheck, {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';
import backend, {BACKEND_EVENTS} from '@backend';

export const OFFLINE_SYNC_PREFS_NAMESPACE = 'offlineSync';
const DEFAULT_MAX_CHATS = 25;
const DEFAULT_HISTORY_LIMIT = 50;
const DEFAULT_CHAT_SPACING_MS = 4000;
export const DEFAULT_BOOT_DELAY_MS = 20000;
const DEFAULT_SYNC_COOLDOWN_MS = 30 * 60 * 1000;
const DEFAULT_USER_IDLE_COOLDOWN_MS = 3000;
const DEFAULT_PAUSE_RECHECK_MS = 1500;
export const DEFAULT_FLOOD_WAIT_FALLBACK_MS = 30000;
export const MAX_FLOOD_WAIT_MS = 300000;
const MAX_FLOOD_RETRIES = 2;
const MAX_TRACKED_SYNCED_PEERS = 200;

const ACTIVITY_EVENTS = ['wheel', 'scroll', 'keydown', 'input', 'pointerdown'];

export function parseFloodWaitMs(error) {
  if(!error) {
    return 0;
  }
  const typeStr = String(error.type || error.message || '');
  const match = typeStr.match(/FLOOD_(?:PREMIUM_)?WAIT_(\d+)/i);
  if(match) {
    const seconds = Number(match[1]);
    if(Number.isFinite(seconds) && seconds > 0) {
      return Math.min(MAX_FLOOD_WAIT_MS, seconds * 1000);
    }
  }
  if(/FLOOD_WAIT/i.test(typeStr)) {
    const seconds = Number(error.seconds);
    if(Number.isFinite(seconds) && seconds > 0) {
      return Math.min(MAX_FLOOD_WAIT_MS, seconds * 1000);
    }
    return DEFAULT_FLOOD_WAIT_FALLBACK_MS;
  }
  return 0;
}

function isNetworkFailureError(error) {
  if(!error) {
    return false;
  }
  const msg = String(error.type || error.message || '');
  return /NETWORK_ERROR|OFFLINE|CONNECTION_CLOSED|ERR_INTERNET_DISCONNECTED|Failed to fetch/i.test(msg);
}

export function isAppOffline() {
  return navigator.onLine === false || backend.session.peekConnectionStatus().offline;
}

export function subscribeConnectivity(listener) {
  let prevOffline = isAppOffline();
  const notify = (forceOnlineTransition = false) => {
    const offline = isAppOffline();
    const transitionedOnline = (prevOffline && !offline) || (forceOnlineTransition && !offline && prevOffline);
    if(offline !== prevOffline || transitionedOnline) {
      prevOffline = offline;
      listener({offline, transitionedOnline});
    }
  };
  const onBrowserOffline = () => {
    if(!prevOffline) {
      prevOffline = true;
      listener({offline: true, transitionedOnline: false});
    }
  };
  const onBrowserOnline = () => {
    const offline = isAppOffline();
    const transitionedOnline = prevOffline && !offline;
    if(offline !== prevOffline || transitionedOnline) {
      prevOffline = offline;
      listener({offline, transitionedOnline});
    }
  };
  const onConnectionStatusChange = () => notify(false);
  const onStateSynchronized = () => notify(true);

  if(typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('offline', onBrowserOffline);
    window.addEventListener('online', onBrowserOnline);
  }
  const unsubscribes = [
    backend.events.on(BACKEND_EVENTS.CONNECTION_STATUS_CHANGE, onConnectionStatusChange),
    backend.events.on(BACKEND_EVENTS.STATE_SYNCHRONIZED, onStateSynchronized)
  ];

  return () => {
    if(typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('offline', onBrowserOffline);
      window.removeEventListener('online', onBrowserOnline);
    }
    unsubscribes.forEach((unsubscribe) => unsubscribe());
  };
}

function getOfflineSyncEnabled() {
  const stored = userPreferences.getNamespace(OFFLINE_SYNC_PREFS_NAMESPACE, {
    fallback: {offlineSyncEnabled: true}
  });
  return stored?.offlineSyncEnabled !== false;
}

function setOfflineSyncEnabled(enabled) {
  const normalized = Boolean(enabled);
  userPreferences.patchNamespace(OFFLINE_SYNC_PREFS_NAMESPACE, {
    offlineSyncEnabled: normalized
  });
  return normalized;
}

function createLocalHistorySyncer() {
  const getAccountKey = () => `acc_${getCurrentAccount?.() || 1}`;
  const readPersistedAccountState = () => {
    try {
      const stored = userPreferences.getNamespace(OFFLINE_SYNC_PREFS_NAMESPACE, {fallback: {}});
      const entry = stored?.[getAccountKey()];
      return {
        lastSyncAt: Number(entry?.lastSyncAt) || 0,
        syncedTopMids: entry?.syncedTopMids && typeof entry.syncedTopMids === 'object' ? {...entry.syncedTopMids} : {}
      };
    } catch(_err) {
      return {lastSyncAt: 0, syncedTopMids: {}};
    }
  };
  const writePersistedAccountState = (nextLastSyncAt, nextTopMids) => {
    try {
      const keys = Object.keys(nextTopMids);
      const trimmed = keys.length > MAX_TRACKED_SYNCED_PEERS ?
        Object.fromEntries(keys.slice(-MAX_TRACKED_SYNCED_PEERS).map((k) => [k, nextTopMids[k]])) :
        nextTopMids;
      userPreferences.patchNamespace(OFFLINE_SYNC_PREFS_NAMESPACE, {
        [getAccountKey()]: {
          lastSyncAt: nextLastSyncAt,
          syncedTopMids: trimmed
        }
      });
    } catch(_err) {}
  };

  let running = false;
  let manualPaused = false;
  let explicitOnline = true;
  let heavyAnimating = false;
  let activeCall = false;
  let lastUserActivityAt = 0;
  let syncedChats = 0;
  let totalChats = 0;
  let lastSyncAt = 0;
  let floodWaitUntil = 0;
  let runVersion = 0;
  let bootTimer = null;
  let wakeSleep = null;
  let sleepTimer = null;
  let listenersAttached = false;
  let callUnsubscribes = [];
  let unsubscribeHeavyAnim = null;
  let unsubscribeConnectivity = null;
  let enabled = getOfflineSyncEnabled();
  const statusListeners = new Set();

  function getStatus() {
    return {
      syncedChats,
      totalChats,
      running,
      paused: manualPaused,
      lastSyncAt,
      enabled,
      floodWaitUntil
    };
  }

  function emitStatus() {
    const snapshot = getStatus();
    for(const listener of statusListeners) {
      try {
        listener(snapshot);
      } catch(_err) {}
    }
  }

  function clearSleep() {
    if(sleepTimer) {
      clearTimeout(sleepTimer);
      sleepTimer = null;
    }
    if(wakeSleep) {
      const resolve = wakeSleep;
      wakeSleep = null;
      resolve();
    }
  }

  function sleep(ms) {
    if(ms <= 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if(settled) {
          return;
        }
        settled = true;
        if(sleepTimer) {
          clearTimeout(sleepTimer);
          sleepTimer = null;
        }
        if(wakeSleep === done) {
          wakeSleep = null;
        }
        resolve();
      };
      wakeSleep = done;
      sleepTimer = setTimeout(done, ms);
    });
  }

  function isBrowserHidden() {
    if(idleController.hostBackgrounded) {
      return true;
    }
    return typeof document !== 'undefined' && document.visibilityState === 'hidden';
  }

  function isInActiveCall() {
    if(activeCall) {
      return true;
    }
    if(typeof document !== 'undefined' && typeof document.querySelector === 'function') {
      return Boolean(document.querySelector('.call-container, .group-call-container'));
    }
    return false;
  }

  function isHeavyAnimationRunning() {
    if(heavyAnimating) {
      return true;
    }
    try {
      const promise = getHeavyAnimationPromise();
      return Boolean(promise && !promise.isFulfilled);
    } catch(_err) {
      return false;
    }
  }

  function isOnlineNow() {
    return explicitOnline && !isAppOffline();
  }

  function isUserRecentlyActive() {
    if(!lastUserActivityAt) {
      return false;
    }
    return Date.now() - lastUserActivityAt < DEFAULT_USER_IDLE_COOLDOWN_MS;
  }

  function shouldPauseNow() {
    return (
      !enabled ||
      manualPaused ||
      !isOnlineNow() ||
      isBrowserHidden() ||
      isInActiveCall() ||
      isHeavyAnimationRunning() ||
      isUserRecentlyActive()
    );
  }

  function notifyUserActivity() {
    lastUserActivityAt = Date.now();
  }

  function onVisibilityChange() {
    if(!isBrowserHidden()) {
      clearSleep();
    }
  }

  function onCallUpdate(call) {
    if(!call) {
      return;
    }
    const prev = activeCall;
    activeCall = !backend.model.call.isDiscarded(call);
    if(prev && !activeCall) {
      clearSleep();
    }
  }

  function onGroupCallUpdate(groupCall) {
    if(!groupCall) {
      return;
    }
    const prev = activeCall;
    activeCall = !backend.model.call.isGroupCallDiscarded(groupCall);
    if(prev && !activeCall) {
      clearSleep();
    }
  }

  function attachRuntimeListeners() {
    if(listenersAttached) {
      return;
    }
    listenersAttached = true;
    if(typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      for(const eventName of ACTIVITY_EVENTS) {
        window.addEventListener(eventName, notifyUserActivity, {passive: true, capture: true});
      }
    }
    if(typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    try {
      unsubscribeHeavyAnim = useHeavyAnimationCheck(
        () => {
          heavyAnimating = true;
        },
        () => {
          heavyAnimating = false;
          clearSleep();
        }
      );
    } catch(_err) {
      unsubscribeHeavyAnim = null;
    }
    unsubscribeConnectivity = subscribeConnectivity(({offline}) => {
      if(!offline) {
        clearSleep();
      }
    });
    callUnsubscribes = [
      backend.events.on(BACKEND_EVENTS.CALL_UPDATE, onCallUpdate),
      backend.events.on(BACKEND_EVENTS.GROUP_CALL_UPDATE, onGroupCallUpdate)
    ];
  }

  function detachRuntimeListeners() {
    if(!listenersAttached) {
      return;
    }
    listenersAttached = false;
    if(typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      for(const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, notifyUserActivity, {capture: true});
      }
    }
    if(typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
    unsubscribeHeavyAnim?.();
    unsubscribeHeavyAnim = null;
    unsubscribeConnectivity?.();
    unsubscribeConnectivity = null;
    callUnsubscribes.forEach((unsubscribe) => unsubscribe());
    callUnsubscribes = [];
  }

  async function waitUntilReady(version) {
    while(running && version === runVersion) {
      const currentTs = Date.now();
      if(floodWaitUntil > currentTs) {
        await sleep(floodWaitUntil - currentTs);
        continue;
      }
      if(!shouldPauseNow()) {
        return true;
      }
      const userRemaining = lastUserActivityAt
        ? Math.max(0, DEFAULT_USER_IDLE_COOLDOWN_MS - (Date.now() - lastUserActivityAt))
        : 0;
      const waitMs = userRemaining > 0 && !manualPaused && isOnlineNow() && !isBrowserHidden()
        ? Math.min(DEFAULT_PAUSE_RECHECK_MS, userRemaining)
        : DEFAULT_PAUSE_RECHECK_MS;
      await sleep(Math.max(10, waitMs));
    }
    return false;
  }

  async function runSyncLoop(version) {
    try {
      const readyForDialogs = await waitUntilReady(version);
      if(!readyForDialogs || version !== runVersion) {
        return;
      }

      const dialogsResult = await backend.dialogs.list({
        folderId: 0,
        limit: DEFAULT_MAX_CHATS
      });
      if(!running || version !== runVersion) {
        return;
      }

      const dialogs = Array.isArray(dialogsResult?.dialogs) ? dialogsResult.dialogs : [];
      const persisted = readPersistedAccountState();
      const syncedTopMids = persisted.syncedTopMids;
      const entries = [];
      const seen = new Set();
      for(const dialog of dialogs) {
        const peerId = dialog?.peerId;
        if(peerId !== undefined && peerId !== null && !seen.has(peerId)) {
          seen.add(peerId);
          const topMid = Number(backend.model.dialog.topMessageId(dialog)) || 0;
          const peerKey = String(peerId);
          const prevMid = Number(syncedTopMids[peerKey]) || 0;
          // Skip chats that have no new messages since our last persisted offline sync.
          if(topMid > 0 && prevMid >= topMid) {
            continue;
          }
          entries.push({peerId, peerKey, topMid});
          if(entries.length >= DEFAULT_MAX_CHATS) {
            break;
          }
        }
      }

      totalChats = entries.length;
      syncedChats = 0;
      emitStatus();

      for(let i = 0; i < entries.length; i++) {
        const {peerId, peerKey, topMid} = entries[i];
        let floodRetries = 0;

        while(running && version === runVersion) {
          const ready = await waitUntilReady(version);
          if(!ready || version !== runVersion) {
            return;
          }

          try {
            await backend.messages.getHistory({
              peerId,
              limit: DEFAULT_HISTORY_LIMIT
            });
            if(!running || version !== runVersion) {
              return;
            }
            floodWaitUntil = 0;
            syncedChats += 1;
            if(topMid > 0) {
              syncedTopMids[peerKey] = topMid;
            }
            if(syncedChats % 5 === 0) {
              writePersistedAccountState(persisted.lastSyncAt, syncedTopMids);
            }
            emitStatus();
            break;
          } catch(error) {
            if(!running || version !== runVersion) {
              return;
            }
            const floodMs = parseFloodWaitMs(error);
            if(floodMs > 0) {
              floodWaitUntil = Date.now() + floodMs;
              emitStatus();
              if(floodRetries < MAX_FLOOD_RETRIES) {
                floodRetries += 1;
                continue;
              }
              break;
            }
            if(isNetworkFailureError(error) || !isOnlineNow()) {
              await sleep(DEFAULT_PAUSE_RECHECK_MS);
              continue;
            }
            // Non-transient per-chat error (e.g. restricted/migrated channel) — skip chat
            break;
          }
        }

        if(!running || version !== runVersion) {
          return;
        }

        if(i < entries.length - 1) {
          await sleep(DEFAULT_CHAT_SPACING_MS);
        }
      }

      if(running && version === runVersion) {
        lastSyncAt = Date.now();
        writePersistedAccountState(lastSyncAt, syncedTopMids);
        running = false;
        emitStatus();
      }
    } catch(_error) {
      if(version === runVersion) {
        running = false;
        emitStatus();
      }
    }
  }

  function start({delayMs = 0, force = false} = {}) {
    enabled = getOfflineSyncEnabled();
    if(!enabled) {
      return false;
    }
    if(!force) {
      const persisted = readPersistedAccountState();
      if(persisted.lastSyncAt && (Date.now() - persisted.lastSyncAt) < DEFAULT_SYNC_COOLDOWN_MS) {
        lastSyncAt = persisted.lastSyncAt;
        return false;
      }
    }
    if(running || bootTimer) {
      return true;
    }
    attachRuntimeListeners();
    const version = ++runVersion;
    const launch = () => {
      bootTimer = null;
      if(version !== runVersion || !enabled) {
        return;
      }
      running = true;
      emitStatus();
      void runSyncLoop(version);
    };
    if(delayMs > 0) {
      bootTimer = setTimeout(launch, delayMs);
    } else {
      launch();
    }
    return true;
  }

  function stop() {
    runVersion += 1;
    if(bootTimer) {
      clearTimeout(bootTimer);
      bootTimer = null;
    }
    running = false;
    floodWaitUntil = 0;
    clearSleep();
    emitStatus();
  }

  function pause() {
    if(!manualPaused) {
      manualPaused = true;
      emitStatus();
    }
  }

  function resume() {
    if(manualPaused) {
      manualPaused = false;
      clearSleep();
      emitStatus();
    }
  }

  function syncNow() {
    if(!enabled) {
      return false;
    }
    stop();
    manualPaused = false;
    return start({delayMs: 0});
  }

  function setOnline(online) {
    const next = Boolean(online);
    if(explicitOnline !== next) {
      explicitOnline = next;
      if(next) {
        clearSleep();
      }
      emitStatus();
    }
  }

  function setEnabled(nextEnabled) {
    const normalized = Boolean(nextEnabled);
    enabled = normalized;
    setOfflineSyncEnabled(normalized);
    if(!normalized) {
      stop();
    } else {
      emitStatus();
    }
    return normalized;
  }

  function subscribe(listener) {
    statusListeners.add(listener);
    listener(getStatus());
    return () => {
      statusListeners.delete(listener);
    };
  }

  function destroy() {
    stop();
    detachRuntimeListeners();
    statusListeners.clear();
  }

  return {
    destroy,
    getStatus,
    notifyUserActivity,
    pause,
    resume,
    setEnabled,
    setOnline,
    start,
    stop,
    subscribe,
    syncNow
  };
}

export const localHistorySyncer = createLocalHistorySyncer();
export default localHistorySyncer;
