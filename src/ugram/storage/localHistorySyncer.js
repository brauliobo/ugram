import {ConnectionStatus} from '@lib/mtproto/connectionStatus';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import idleController from '@helpers/idleController';
import rootScope from '@lib/rootScope';
import userPreferences from '@lib/userPreferences';
import useHeavyAnimationCheck, {getHeavyAnimationPromise} from '@hooks/useHeavyAnimationCheck';

export const OFFLINE_SYNC_PREFS_NAMESPACE = 'offlineSync';
export const DEFAULT_MAX_CHATS = 25;
export const DEFAULT_HISTORY_LIMIT = 50;
export const DEFAULT_CHAT_SPACING_MS = 4000;
export const DEFAULT_BOOT_DELAY_MS = 20000;
export const DEFAULT_SYNC_COOLDOWN_MS = 30 * 60 * 1000;
export const DEFAULT_USER_IDLE_COOLDOWN_MS = 3000;
export const DEFAULT_PAUSE_RECHECK_MS = 1500;
export const DEFAULT_FLOOD_WAIT_FALLBACK_MS = 30000;
export const MAX_FLOOD_WAIT_MS = 300000;
const MAX_TRACKED_SYNCED_PEERS = 200;

const ACTIVITY_EVENTS = ['wheel', 'scroll', 'keydown', 'input', 'pointerdown'];

export function parseFloodWaitMs(error) {
  if(!error) {
    return 0;
  }
  const typeStr = String(error.type || error.error_message || error.message || '');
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

export function isAppOffline(connectionStatusMap = rootScope.connectionStatus) {
  if(typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if(!connectionStatusMap || typeof connectionStatusMap !== 'object') {
    return false;
  }
  const netStatuses = Object.entries(connectionStatusMap)
    .filter(([key]) => key.startsWith('NET-'))
    .map(([, entry]) => entry?.status)
    .filter((status) => status !== undefined);
  if(!netStatuses.length) {
    return false;
  }
  if(netStatuses.includes(ConnectionStatus.Connected)) {
    return false;
  }
  return netStatuses.some(
    (status) => status === ConnectionStatus.Closed || status === ConnectionStatus.TimedOut
  );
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
  rootScope.addEventListener('connection_status_change', onConnectionStatusChange);
  rootScope.addEventListener('state_synchronized', onStateSynchronized);

  return () => {
    if(typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('offline', onBrowserOffline);
      window.removeEventListener('online', onBrowserOnline);
    }
    rootScope.removeEventListener('connection_status_change', onConnectionStatusChange);
    rootScope.removeEventListener('state_synchronized', onStateSynchronized);
  };
}

export function getOfflineSyncEnabled(prefs = userPreferences) {
  const stored = prefs.getNamespace(OFFLINE_SYNC_PREFS_NAMESPACE, {
    fallback: {offlineSyncEnabled: true}
  });
  return stored?.offlineSyncEnabled !== false;
}

export function setOfflineSyncEnabled(enabled, prefs = userPreferences) {
  const normalized = Boolean(enabled);
  prefs.patchNamespace(OFFLINE_SYNC_PREFS_NAMESPACE, {
    offlineSyncEnabled: normalized
  });
  return normalized;
}

export function createLocalHistorySyncer(options = {}) {
  const maxChats = options.maxChats ?? DEFAULT_MAX_CHATS;
  const historyLimit = options.historyLimit ?? DEFAULT_HISTORY_LIMIT;
  const chatSpacingMs = options.chatSpacingMs ?? DEFAULT_CHAT_SPACING_MS;
  const syncCooldownMs = options.syncCooldownMs ?? DEFAULT_SYNC_COOLDOWN_MS;
  const userIdleCooldownMs = options.userIdleCooldownMs ?? DEFAULT_USER_IDLE_COOLDOWN_MS;
  const pauseRecheckMs = options.pauseRecheckMs ?? DEFAULT_PAUSE_RECHECK_MS;
  const maxFloodRetries = options.maxFloodRetries ?? 2;
  const now = options.now || (() => Date.now());
  const prefs = options.userPreferences || userPreferences;
  const shouldPersistState = options.persistPreference !== false;
  const getManagers = () => options.managers || boundManagers || rootScope.managers;

  const getAccountKey = () => `acc_${getCurrentAccount?.() || 1}`;
  const readPersistedAccountState = () => {
    if(!shouldPersistState) {
      return {lastSyncAt: 0, syncedTopMids: {}};
    }
    try {
      const stored = prefs.getNamespace(OFFLINE_SYNC_PREFS_NAMESPACE, {fallback: {}});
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
    if(!shouldPersistState) {
      return;
    }
    try {
      const keys = Object.keys(nextTopMids);
      const trimmed = keys.length > MAX_TRACKED_SYNCED_PEERS ?
        Object.fromEntries(keys.slice(-MAX_TRACKED_SYNCED_PEERS).map((k) => [k, nextTopMids[k]])) :
        nextTopMids;
      prefs.patchNamespace(OFFLINE_SYNC_PREFS_NAMESPACE, {
        [getAccountKey()]: {
          lastSyncAt: nextLastSyncAt,
          syncedTopMids: trimmed
        }
      });
    } catch(_err) {}
  };

  let boundManagers = options.managers || null;
  let running = false;
  let manualPaused = false;
  let explicitOnline = options.initialOnline ?? true;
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
  let unsubscribeHeavyAnim = null;
  let unsubscribeConnectivity = null;
  let enabled = options.enabled !== undefined ? Boolean(options.enabled) : getOfflineSyncEnabled(prefs);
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
    if(typeof options.isDocumentHidden === 'function') {
      return Boolean(options.isDocumentHidden());
    }
    if(shouldPersistState && idleController.hostBackgrounded) {
      return true;
    }
    return typeof document !== 'undefined' && document.visibilityState === 'hidden';
  }

  function isInActiveCall() {
    if(typeof options.isInActiveCall === 'function') {
      return Boolean(options.isInActiveCall());
    }
    if(activeCall) {
      return true;
    }
    if(typeof document !== 'undefined' && typeof document.querySelector === 'function') {
      return Boolean(document.querySelector('.call-container, .group-call-container'));
    }
    return false;
  }

  function isHeavyAnimationRunning() {
    if(typeof options.isHeavyAnimation === 'function') {
      return Boolean(options.isHeavyAnimation());
    }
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
    if(typeof options.isOnline === 'function') {
      return Boolean(options.isOnline()) && explicitOnline;
    }
    return explicitOnline && !isAppOffline();
  }

  function isUserRecentlyActive() {
    if(!lastUserActivityAt || userIdleCooldownMs <= 0) {
      return false;
    }
    return now() - lastUserActivityAt < userIdleCooldownMs;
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
    lastUserActivityAt = now();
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
    activeCall = call._ !== 'phoneCallDiscarded';
    if(prev && !activeCall) {
      clearSleep();
    }
  }

  function onGroupCallUpdate(groupCall) {
    if(!groupCall) {
      return;
    }
    const prev = activeCall;
    activeCall = groupCall._ !== 'groupCallDiscarded';
    if(prev && !activeCall) {
      clearSleep();
    }
  }

  function attachRuntimeListeners() {
    if(listenersAttached || options.attachDomListeners === false) {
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
    rootScope.addEventListener('call_update', onCallUpdate);
    rootScope.addEventListener('group_call_update', onGroupCallUpdate);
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
    rootScope.removeEventListener('call_update', onCallUpdate);
    rootScope.removeEventListener('group_call_update', onGroupCallUpdate);
  }

  async function waitUntilReady(version) {
    while(running && version === runVersion) {
      const currentTs = now();
      if(floodWaitUntil > currentTs) {
        await sleep(floodWaitUntil - currentTs);
        continue;
      }
      if(!shouldPauseNow()) {
        return true;
      }
      const userRemaining = lastUserActivityAt
        ? Math.max(0, userIdleCooldownMs - (now() - lastUserActivityAt))
        : 0;
      const waitMs = userRemaining > 0 && !manualPaused && isOnlineNow() && !isBrowserHidden()
        ? Math.min(pauseRecheckMs, userRemaining)
        : pauseRecheckMs;
      await sleep(Math.max(10, waitMs));
    }
    return false;
  }

  async function runSyncLoop(version) {
    const managers = getManagers();
    if(!managers?.dialogsStorage?.getDialogs || !managers?.appMessagesManager?.getHistory) {
      running = false;
      emitStatus();
      return;
    }

    try {
      const readyForDialogs = await waitUntilReady(version);
      if(!readyForDialogs || version !== runVersion) {
        return;
      }

      const dialogsResult = await managers.dialogsStorage.getDialogs({
        filterId: 0,
        limit: maxChats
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
          const topMid = Number(dialog.top_message) || 0;
          const peerKey = String(peerId);
          const prevMid = Number(syncedTopMids[peerKey]) || 0;
          // Skip chats that have no new messages since our last persisted offline sync.
          if(shouldPersistState && topMid > 0 && prevMid >= topMid) {
            continue;
          }
          entries.push({peerId, peerKey, topMid});
          if(entries.length >= maxChats) {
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
            await managers.appMessagesManager.getHistory({
              peerId,
              limit: historyLimit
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
              floodWaitUntil = now() + floodMs;
              emitStatus();
              if(floodRetries < maxFloodRetries) {
                floodRetries += 1;
                continue;
              }
              break;
            }
            if(isNetworkFailureError(error) || !isOnlineNow()) {
              await sleep(pauseRecheckMs);
              continue;
            }
            // Non-transient per-chat error (e.g. restricted/migrated channel) — skip chat
            break;
          }
        }

        if(!running || version !== runVersion) {
          return;
        }

        if(i < entries.length - 1 && chatSpacingMs > 0) {
          await sleep(chatSpacingMs);
        }
      }

      if(running && version === runVersion) {
        lastSyncAt = now();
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

  function start({managers, delayMs = 0, force = false} = {}) {
    if(managers) {
      boundManagers = managers;
    }
    if(options.enabled === undefined) {
      enabled = getOfflineSyncEnabled(prefs);
    }
    if(!enabled) {
      return false;
    }
    if(!force && shouldPersistState && syncCooldownMs > 0) {
      const persisted = readPersistedAccountState();
      if(persisted.lastSyncAt && (now() - persisted.lastSyncAt) < syncCooldownMs) {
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

  function syncNow({managers} = {}) {
    if(managers) {
      boundManagers = managers;
    }
    if(!enabled) {
      return false;
    }
    stop();
    manualPaused = false;
    return start({managers: boundManagers, delayMs: 0});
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
    if(options.persistPreference !== false) {
      setOfflineSyncEnabled(normalized, prefs);
    }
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
