import {EventEmitter} from 'node:events';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';
import I18n from '@lib/langPack';
import rootScope from '@lib/rootScope';
import userPreferences from '@lib/userPreferences';
import ConnectionStatusComponent, {normalizeOutboxStatus} from '@components/connectionStatus';
import {
  createLocalHistorySyncer,
  DEFAULT_BOOT_DELAY_MS,
  parseFloodWaitMs
} from '@/ugram/storage/localHistorySyncer';
import {mockBackend} from '@/tests/helpers/mockBackend';

const {createPendingJobHandlers} = require('../../electron/automation/pendingJobs');
const {
  bindServiceNavigation,
  createOfflineReloadManager,
  isOfflineNetworkErrorCode,
  OFFLINE_NETWORK_ERROR_CODES
} = require('../../electron/serviceNavigation');

function setNavigatorOnline(online) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: online
  });
}

describe('localHistorySyncer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setNavigatorOnline(true);
    userPreferences.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    setNavigatorOnline(true);
    userPreferences.clear();
  });

  it('rate-limits history sync across dialogs and reports live progress', async() => {
    const getDialogs = vi.fn(async() => ({
      dialogs: [{peerId: 101}, {peerId: 202}, {peerId: 303}]
    }));
    const getHistory = vi.fn(async() => ({messages: []}));
    const snapshots = [];

    const syncer = createLocalHistorySyncer({
      managers: ((__m) => { mockBackend({dialogs: {...__m.dialogsStorage}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
        dialogsStorage: {getDialogs},
        appMessagesManager: {getHistory}
      }),
      chatSpacingMs: 2500,
      historyLimit: 100,
      maxChats: 40,
      attachDomListeners: false,
      persistPreference: false,
      enabled: true
    });

    const unsub = syncer.subscribe((status) => snapshots.push({...status}));
    syncer.start({delayMs: 0});

    await vi.advanceTimersByTimeAsync(10);
    expect(getDialogs).toHaveBeenCalledWith({filterId: 0, limit: 40});
    expect(getHistory).toHaveBeenCalledTimes(1);
    expect(getHistory).toHaveBeenNthCalledWith(1, {peerId: 101, limit: 100});
    expect(syncer.getStatus().syncedChats).toBe(1);
    expect(syncer.getStatus().totalChats).toBe(3);
    expect(syncer.getStatus().running).toBe(true);

    // Still spaced before 2500ms
    await vi.advanceTimersByTimeAsync(2000);
    expect(getHistory).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(600);
    expect(getHistory).toHaveBeenCalledTimes(2);
    expect(getHistory).toHaveBeenNthCalledWith(2, {peerId: 202, limit: 100});
    expect(syncer.getStatus().syncedChats).toBe(2);

    await vi.advanceTimersByTimeAsync(2600);
    expect(getHistory).toHaveBeenCalledTimes(3);
    expect(getHistory).toHaveBeenNthCalledWith(3, {peerId: 303, limit: 100});
    expect(syncer.getStatus().syncedChats).toBe(3);
    expect(syncer.getStatus().running).toBe(false);
    expect(syncer.getStatus().lastSyncAt).toBeGreaterThan(0);
    expect(snapshots.some((s) => s.syncedChats === 2 && s.totalChats === 3)).toBe(true);

    unsub();
    syncer.destroy();
  });

  it('pauses when offline, hidden, in an active call, or user is active and resumes cleanly', async() => {
    let hidden = false;
    let inCall = false;
    const getDialogs = vi.fn(async() => ({
      dialogs: [{peerId: 1}, {peerId: 2}, {peerId: 3}]
    }));
    const getHistory = vi.fn(async() => ({messages: []}));

    const syncer = createLocalHistorySyncer({
      managers: ((__m) => { mockBackend({dialogs: {...__m.dialogsStorage}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
        dialogsStorage: {getDialogs},
        appMessagesManager: {getHistory}
      }),
      chatSpacingMs: 500,
      userIdleCooldownMs: 1000,
      pauseRecheckMs: 200,
      isDocumentHidden: () => hidden,
      isInActiveCall: () => inCall,
      attachDomListeners: false,
      persistPreference: false,
      enabled: true
    });

    syncer.start();
    await vi.advanceTimersByTimeAsync(20);
    expect(getHistory).toHaveBeenCalledTimes(1);

    // Go offline before second chat
    syncer.setOnline(false);
    await vi.advanceTimersByTimeAsync(2000);
    expect(getHistory).toHaveBeenCalledTimes(1);

    // Come back online, but mark tab hidden & active call
    hidden = true;
    inCall = true;
    syncer.setOnline(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(getHistory).toHaveBeenCalledTimes(1);

    // Clear hidden & call, simulate user typing/scrolling
    hidden = false;
    inCall = false;
    syncer.notifyUserActivity();
    await vi.advanceTimersByTimeAsync(500);
    expect(getHistory).toHaveBeenCalledTimes(1);

    // After user idle cooldown passes, sync resumes and completes remaining chats
    await vi.advanceTimersByTimeAsync(2500);
    expect(getHistory).toHaveBeenCalledTimes(3);
    expect(syncer.getStatus().running).toBe(false);
    syncer.destroy();
  });

  it('backs off on FLOOD_WAIT and retries the chat after waiting', async() => {
    expect(parseFloodWaitMs({type: 'FLOOD_WAIT_12'})).toBe(12000);
    expect(parseFloodWaitMs({message: 'FLOOD_PREMIUM_WAIT_5'})).toBe(5000);
    expect(parseFloodWaitMs({type: 'CHANNEL_PRIVATE'})).toBe(0);

    let firstAttempt = true;
    const getDialogs = vi.fn(async() => ({
      dialogs: [{peerId: 42}, {peerId: 43}]
    }));
    const getHistory = vi.fn(async({peerId}) => {
      if(peerId === 42 && firstAttempt) {
        firstAttempt = false;
        const err = new Error('FLOOD_WAIT_4');
        err.type = 'FLOOD_WAIT_4';
        throw err;
      }
      return {messages: []};
    });

    const syncer = createLocalHistorySyncer({
      managers: ((__m) => { mockBackend({dialogs: {...__m.dialogsStorage}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
        dialogsStorage: {getDialogs},
        appMessagesManager: {getHistory}
      }),
      chatSpacingMs: 500,
      pauseRecheckMs: 200,
      attachDomListeners: false,
      persistPreference: false,
      enabled: true
    });

    syncer.start();
    await vi.advanceTimersByTimeAsync(20);
    expect(getHistory).toHaveBeenCalledTimes(1);
    expect(syncer.getStatus().syncedChats).toBe(0);
    expect(syncer.getStatus().floodWaitUntil).toBeGreaterThan(Date.now());

    // Must not retry before the 4s flood wait elapses
    await vi.advanceTimersByTimeAsync(3000);
    expect(getHistory).toHaveBeenCalledTimes(1);

    // Once 4s passes, retries chat 42 and then proceeds to chat 43
    await vi.advanceTimersByTimeAsync(2000);
    expect(getHistory).toHaveBeenCalledTimes(3);
    expect(syncer.getStatus().syncedChats).toBe(2);
    expect(syncer.getStatus().running).toBe(false);
    syncer.destroy();
  });

  it('skips already-synced dialogs on subsequent runs and honors cooldown unless forced', async() => {
    let topMid101 = 500;
    const getDialogs = vi.fn(async() => ({
      dialogs: [
        {peerId: 101, top_message: topMid101},
        {peerId: 202, top_message: 300}
      ]
    }));
    const getHistory = vi.fn(async() => ({messages: []}));

    const syncer = createLocalHistorySyncer({
      managers: ((__m) => { mockBackend({dialogs: {...__m.dialogsStorage}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
        dialogsStorage: {getDialogs},
        appMessagesManager: {getHistory}
      }),
      chatSpacingMs: 50,
      syncCooldownMs: 60000,
      attachDomListeners: false,
      persistPreference: true,
      enabled: true
    });

    // First sweep syncs both dialogs
    expect(syncer.start({delayMs: 0})).toBe(true);
    await vi.advanceTimersByTimeAsync(200);
    expect(getHistory).toHaveBeenCalledTimes(2);

    // Within cooldown, non-forced start skips completely (0 RPCs)
    expect(syncer.start({delayMs: 0})).toBe(false);
    expect(getHistory).toHaveBeenCalledTimes(2);

    // After cooldown, only peer 101 with a newer top_message is fetched; peer 202 is skipped
    topMid101 = 505;
    await vi.advanceTimersByTimeAsync(65000);
    expect(syncer.start({delayMs: 0})).toBe(true);
    await vi.advanceTimersByTimeAsync(200);
    expect(getHistory).toHaveBeenCalledTimes(3);
    expect(getHistory).toHaveBeenLastCalledWith({peerId: 101, limit: 50});
    syncer.destroy();
  });
});

describe('ConnectionStatusComponent offline & outbox UI', () => {
  let chatsContainer;
  let component;
  let prevManagers;

  beforeEach(() => {
    vi.useFakeTimers();
    setNavigatorOnline(true);
    prevManagers = rootScope.managers;
    I18n.strings.set('Ugram.Offline.UsingLocalHistory', {
      _: 'langPackString',
      key: 'Ugram.Offline.UsingLocalHistory',
      value: 'Offline — using local history'
    });
    I18n.strings.set('Ugram.Offline.WaitingToSend', {
      _: 'langPackString',
      key: 'Ugram.Offline.WaitingToSend',
      value: '%s waiting to send'
    });
    I18n.strings.set('Ugram.Offline.FailedToSend', {
      _: 'langPackString',
      key: 'Ugram.Offline.FailedToSend',
      value: '%s failed to send'
    });
    chatsContainer = document.createElement('div');
    document.body.append(chatsContainer);
  });

  afterEach(() => {
    component?.destroy();
    component = null;
    chatsContainer?.remove();
    rootScope.managers = prevManagers;
    vi.useRealTimers();
    setNavigatorOnline(true);
  });

  it('shows offline banner immediately on window offline and updates outbox pending/failed badges', async() => {
    const syncerStub = {
      start: vi.fn(),
      setOnline: vi.fn()
    };
    const managers = ((__m) => { mockBackend({session: {...__m.apiManager, ...(__m.apiManager?.getBaseDcId ? {getPrimaryEndpointId: __m.apiManager.getBaseDcId} : {}), ...__m.rootScope, ...__m.apiUpdatesManager, ...(__m.apiUpdatesManager?.attach ? {attachUpdates: __m.apiUpdatesManager.attach} : {}), ...(__m.apiUpdatesManager?.forceGetDifference ? {syncUpdates: __m.apiUpdatesManager.forceGetDifference} : {}), ...(__m.apiUpdatesManager?.processUpdateMessage ? {processUpdate: __m.apiUpdatesManager.processUpdateMessage} : {}), ...__m.networkerFactory, ...(__m.networkerFactory?.forceReconnectTimeout ? {forceReconnect: __m.networkerFactory.forceReconnectTimeout} : {})}}); return __m; })({
      apiManager: {getBaseDcId: vi.fn(async() => 2)},
      rootScope: {
        getConnectionStatus: vi.fn(async() => ({
          'NET-2': {status: ConnectionStatus.Connected}
        }))
      },
      apiUpdatesManager: {forceGetDifference: vi.fn()},
      networkerFactory: {forceReconnectTimeout: vi.fn()}
    });
    rootScope.managers = managers;
    const inputSearch = {
      setPlaceholder: vi.fn(),
      isLoading: vi.fn(() => false),
      toggleLoading: vi.fn()
    };

    component = new ConnectionStatusComponent();
    component.construct(managers, chatsContainer, inputSearch, {syncer: syncerStub});

    const bar = chatsContainer.querySelector('[data-testid="ugram-offline-status-bar"]');
    expect(bar).toBeTruthy();
    expect(bar.hidden).toBe(true);

    // Browser goes offline -> immediate offline banner without waiting for WS timeout
    setNavigatorOnline(false);
    window.dispatchEvent(new Event('offline'));
    expect(bar.hidden).toBe(false);
    expect(bar.querySelector('[data-testid="ugram-offline-banner"]')).toBeTruthy();
    expect(syncerStub.setOnline).toHaveBeenCalledWith(false);

    // Outbox updates with 3 pending and 1 failed
    rootScope.dispatchEventSingle('ugram_outbox_updated', {count: 4, pending: 3, failed: 1});
    const pendingBadge = bar.querySelector('[data-testid="ugram-outbox-pending-badge"]');
    const failedBadge = bar.querySelector('[data-testid="ugram-outbox-failed-badge"]');
    expect(pendingBadge).toBeTruthy();
    expect(failedBadge).toBeTruthy();
    expect(pendingBadge.dataset.count).toBe('3');
    expect(failedBadge.dataset.count).toBe('1');
    expect(pendingBadge.textContent).toContain('3 waiting to send');
    expect(failedBadge.textContent).toContain('1 failed to send');
    expect(bar.querySelector('[data-testid="ugram-offline-banner"]').textContent).toContain('Offline — using local history');

    // Back online -> schedules boot sync after 10s delay, offline pill clears while outbox remains until flushed
    setNavigatorOnline(true);
    window.dispatchEvent(new Event('online'));
    await Promise.resolve();
    await Promise.resolve();
    expect(bar.querySelector('[data-testid="ugram-offline-banner"]')).toBeNull();
    expect(bar.hidden).toBe(false);
    expect(syncerStub.start).toHaveBeenCalledWith({
      managers,
      delayMs: DEFAULT_BOOT_DELAY_MS
    });

    // Outbox flushes -> bar hides cleanly
    rootScope.dispatchEventSingle('ugram_outbox_updated', {count: 0});
    expect(bar.hidden).toBe(true);
    expect(bar.children.length).toBe(0);
  });

  it('normalizes multiple outbox payload shapes safely', () => {
    expect(normalizeOutboxStatus({count: 3})).toEqual({pending: 3, failed: 0});
    expect(normalizeOutboxStatus({count: 4, failedCount: 1})).toEqual({pending: 3, failed: 1});
    expect(normalizeOutboxStatus({
      items: [{status: 'pending'}, {status: 'failed'}, {status: 'queued'}]
    })).toEqual({pending: 2, failed: 1});
    expect(normalizeOutboxStatus(null)).toEqual({pending: 0, failed: 0});
  });
});

describe('electron/automation/pendingJobs offline resilience', () => {
  function createPendingJobTestHarness({initialNow = 10000, isOnline = null} = {}) {
    let currentTs = initialNow;
    const rule = {id: 'r1', stats: {succeeded: 0, failed: 0, lastRunAt: 0}};
    const run = {id: 'run1', status: 'waiting_reply', steps: [], timeline: [], seenKey: 'k1'};
    const store = {
      masterEnabled: true,
      rules: [rule],
      runs: [run],
      pendingJobs: [{
        id: 'job1',
        ruleId: 'r1',
        runId: 'run1',
        botPeerId: 777,
        targetPeerIds: [-1001],
        targetPeers: [{peerId: -1001, title: 'Clips'}],
        collectedMids: [900],
        status: 'waiting',
        createdAt: initialNow,
        expiresAt: initialNow + 5000,
        seenKey: 'k1',
        timeline: []
      }],
      seenKeys: {k1: initialNow}
    };
    const requestTelegramRuntime = vi.fn(async() => ({
      forwarded: true,
      results: [{peerId: -1001, ok: true}]
    }));
    const handlers = createPendingJobHandlers({
      store,
      albumTimers: new Map(),
      incomingAlbumBuckets: new Map(),
      albumDebounceMs: 250,
      now: () => currentTs,
      isDestroyed: () => false,
      findRule: (id) => store.rules.find((r) => r.id === id) || null,
      findRun: (id) => store.runs.find((r) => r.id === id) || null,
      clearSeenKey: (key) => {
        delete store.seenKeys[key];
      },
      recordProgress: vi.fn(),
      saveStore: vi.fn(),
      emitStateChange: vi.fn(),
      getState: () => store,
      requestTelegramRuntime,
      handleEvent: vi.fn(async() => []),
      isOnline
    });

    return {
      store,
      run,
      handlers,
      requestTelegramRuntime,
      advance: (ms) => {
        currentTs += ms;
      }
    };
  }

  it('pauses TTL countdown while offline, accumulates pausedMs, and resumes expiration after reconnect', () => {
    const {store, run, handlers, advance} = createPendingJobTestHarness({initialNow: 10000});

    // Go offline after 1s (4s of TTL remaining)
    advance(1000);
    handlers.setTelegramOnline(false);

    // Stay offline for 20s (far past original expiresAt of 15000)
    advance(20000);
    expect(handlers.pruneExpiredPendingJobs()).toBe(false);
    expect(store.pendingJobs).toHaveLength(1);
    expect(run.status).toBe('waiting_reply');

    // Reconnect at t = 31000 -> pausedMs = 20000, expiresAt extended from 15000 to 35000
    handlers.setTelegramOnline(true);
    expect(store.pendingJobs[0].pausedMs).toBe(20000);
    expect(store.pendingJobs[0].expiresAt).toBe(35000);

    // 3s after reconnect (t = 34000) -> still alive
    advance(3000);
    expect(handlers.pruneExpiredPendingJobs()).toBe(false);
    expect(store.pendingJobs).toHaveLength(1);

    // 2s later (t = 36000) -> now expires normally
    advance(2000);
    expect(handlers.pruneExpiredPendingJobs()).toBe(true);
    expect(store.pendingJobs).toHaveLength(0);
    expect(run.status).toBe('failed');
  });

  it('defers flushPendingJobForward while offline and auto-flushes on reconnect', async() => {
    let online = false;
    const {store, run, handlers, requestTelegramRuntime} = createPendingJobTestHarness({
      initialNow: 10000,
      isOnline: () => online
    });

    const deferredResult = await handlers.flushPendingJobForward('job1');
    expect(deferredResult).toMatchObject({jobId: 'job1', forwarded: false, deferred: true, reason: 'offline'});
    expect(requestTelegramRuntime).not.toHaveBeenCalled();
    expect(store.pendingJobs).toHaveLength(1);
    expect(handlers.getDeferredForwardJobIds()).toEqual(['job1']);

    // Connectivity returns -> flush resumes automatically
    online = true;
    handlers.setTelegramOnline(true);
    await vi.waitFor(() => {
      expect(requestTelegramRuntime).toHaveBeenCalledTimes(1);
    });
    expect(store.pendingJobs).toHaveLength(0);
    expect(run.status).toBe('succeeded');
    expect(handlers.getDeferredForwardJobIds()).toEqual([]);
  });
});

describe('electron/serviceNavigation offline error detection & auto-reload', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('detects Chromium network-offline error codes accurately', () => {
    expect(isOfflineNetworkErrorCode(OFFLINE_NETWORK_ERROR_CODES.ERR_INTERNET_DISCONNECTED)).toBe(true);
    expect(isOfflineNetworkErrorCode(OFFLINE_NETWORK_ERROR_CODES.ERR_NAME_NOT_RESOLVED)).toBe(true);
    expect(isOfflineNetworkErrorCode(OFFLINE_NETWORK_ERROR_CODES.ERR_ADDRESS_UNREACHABLE)).toBe(true);
    expect(isOfflineNetworkErrorCode(OFFLINE_NETWORK_ERROR_CODES.ERR_NETWORK_CHANGED)).toBe(true);
    expect(isOfflineNetworkErrorCode(-3)).toBe(false);
    expect(isOfflineNetworkErrorCode(-202)).toBe(false);
  });

  it('marks service views as offline-deferred on did-fail-load and auto-reloads on reconnect', async() => {
    let online = false;
    const offlineReloads = createOfflineReloadManager({
      isNetworkOnline: () => online,
      pollIntervalMs: 1000
    });

    const wc = Object.assign(new EventEmitter(), {
      getURL: vi.fn(() => 'chrome-error://chromewebdata/'),
      loadURL: vi.fn(async() => {}),
      reload: vi.fn(),
      isDestroyed: vi.fn(() => false),
      setWindowOpenHandler: vi.fn()
    });

    const nav = bindServiceNavigation({
      wc,
      mode: 'x',
      viewKey: 'x:default',
      offlineReloads,
      mainWindow: null,
      dialog: null,
      openExternal: vi.fn()
    });

    // Subframe failure must be ignored
    wc.emit('did-fail-load', {}, -106, 'ERR_INTERNET_DISCONNECTED', 'https://x.com/home', false);
    expect(nav.isOfflineDeferred()).toBe(false);
    expect(offlineReloads.isOfflineDeferred('x:default')).toBe(false);

    // Main-frame ERR_INTERNET_DISCONNECTED marks view as offline-deferred
    wc.emit('did-fail-load', {}, -106, 'ERR_INTERNET_DISCONNECTED', 'https://x.com/home', true);
    expect(nav.isOfflineDeferred()).toBe(true);
    expect(offlineReloads.isOfflineDeferred('x:default')).toBe(true);
    expect(offlineReloads.listOfflineDeferred()).toHaveLength(1);

    // While still offline, polling does not reload
    await vi.advanceTimersByTimeAsync(2500);
    expect(wc.loadURL).not.toHaveBeenCalled();
    expect(wc.reload).not.toHaveBeenCalled();

    // Once connectivity returns, poll auto-reloads the deferred URL
    online = true;
    await vi.advanceTimersByTimeAsync(1100);
    expect(wc.loadURL).toHaveBeenCalledWith('https://x.com/home');
    expect(offlineReloads.isOfflineDeferred('x:default')).toBe(false);

    offlineReloads.dispose();
  });
});
