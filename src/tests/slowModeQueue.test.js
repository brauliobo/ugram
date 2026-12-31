import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import SlicedArray from '@helpers/slicedArray';
import {createSlowModeQueue, parseSlowModeWaitSeconds} from '@appManagers/utils/messages/slowModeQueue';
import {AppMessagesManager} from '@appManagers/appMessagesManager';
import {applySlowModeQueueBadge, clearSlowModeQueueBadge} from '@components/chat/ugramHistory';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('parseSlowModeWaitSeconds', () => {
  it('extracts wait seconds from Telegram error objects and strings', () => {
    expect(parseSlowModeWaitSeconds({type: 'SLOWMODE_WAIT_27'})).toBe(27);
    expect(parseSlowModeWaitSeconds({message: 'RPC_ERROR: SLOWMODE_WAIT_15'})).toBe(15);
    expect(parseSlowModeWaitSeconds({error_message: 'SLOWMODE_WAIT_5'})).toBe(5);
    expect(parseSlowModeWaitSeconds('SLOWMODE_WAIT_60')).toBe(60);
  });

  it('returns 0 for non-slow-mode errors or empty values', () => {
    expect(parseSlowModeWaitSeconds({type: 'CHAT_WRITE_FORBIDDEN'})).toBe(0);
    expect(parseSlowModeWaitSeconds({type: 'SLOWMODE_WAIT_0'})).toBe(0);
    expect(parseSlowModeWaitSeconds(null)).toBe(0);
    expect(parseSlowModeWaitSeconds(undefined)).toBe(0);
    expect(parseSlowModeWaitSeconds({})).toBe(0);
  });
});

describe('createSlowModeQueue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('executes normal non-slow-mode sends immediately with 0ms delay', async() => {
    const queue = createSlowModeQueue();
    let invokedSynchronously = false;
    const execute = vi.fn(() => {
      invokedSynchronously = true;
      return Promise.resolve('ok');
    });

    const promise = queue.enqueue({
      peerId: -100,
      key: 'm1',
      waitUntilMs: 0,
      getCooldownMs: () => 0,
      execute
    });

    expect(invokedSynchronously).toBe(true);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(queue.getPendingCount(-100)).toBe(0);
    await expect(promise).resolves.toBe('ok');
  });

  it('queues 3 rapid slow-mode messages in strict FIFO order spaced by slowmode_seconds', async() => {
    const updates = [];
    const queue = createSlowModeQueue({
      safetyMarginMs: 300,
      onQueueUpdate: (info) => updates.push(info)
    });

    const sentOrder = [];
    const sendTimes = [];
    const makeExec = (label) => vi.fn(() => {
      sentOrder.push(label);
      sendTimes.push(Date.now());
      return Promise.resolve(label);
    });

    const peerId = -555;
    const getCooldownMs = () => 10_000;

    const p1 = queue.enqueue({peerId, key: 'm1', getCooldownMs, execute: makeExec('m1')});
    const p2 = queue.enqueue({peerId, key: 'm2', getCooldownMs, execute: makeExec('m2')});
    const p3 = queue.enqueue({peerId, key: 'm3', getCooldownMs, execute: makeExec('m3')});

    expect(sentOrder).toEqual(['m1']);
    expect(queue.getPendingCount(peerId)).toBe(2);
    await expect(p1).resolves.toBe('m1');

    // Still waiting before 10_300ms
    await vi.advanceTimersByTimeAsync(10_299);
    expect(sentOrder).toEqual(['m1']);
    expect(queue.getPendingCount(peerId)).toBe(2);

    // At 10_300ms, m2 sends
    await vi.advanceTimersByTimeAsync(1);
    await expect(p2).resolves.toBe('m2');
    expect(sentOrder).toEqual(['m1', 'm2']);
    expect(queue.getPendingCount(peerId)).toBe(1);

    // At +10_300ms, m3 sends
    await vi.advanceTimersByTimeAsync(10_300);
    await expect(p3).resolves.toBe('m3');
    expect(sentOrder).toEqual(['m1', 'm2', 'm3']);
    expect(queue.getPendingCount(peerId)).toBe(0);

    expect(sendTimes[1] - sendTimes[0]).toBe(10_300);
    expect(sendTimes[2] - sendTimes[1]).toBe(10_300);

    // Queue updates emitted positions and cleared after send
    expect(updates.some((u) => u.key === 'm2' && u.position === 1 && u.sendAtMs > 0)).toBe(true);
    expect(updates.some((u) => u.key === 'm3' && u.position === 2 && u.sendAtMs > 0)).toBe(true);
    expect(updates.some((u) => u.key === 'm3' && u.sendAtMs === 0)).toBe(true);
  });

  it('respects initial waitUntilMs from slowmode_next_send_date', async() => {
    const queue = createSlowModeQueue({safetyMarginMs: 300});
    const execute = vi.fn(() => Promise.resolve('sent'));
    const waitUntilMs = Date.now() + 5000;

    const p = queue.enqueue({
      peerId: -700,
      key: 'm1',
      waitUntilMs,
      getCooldownMs: () => 5000,
      execute
    });

    expect(execute).not.toHaveBeenCalled();
    expect(queue.getPendingCount(-700)).toBe(1);
    expect(queue.getNextAllowedAt(-700)).toBe(waitUntilMs + 300);

    await vi.advanceTimersByTimeAsync(5299);
    expect(execute).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await expect(p).resolves.toBe('sent');
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('auto-retries transparently on SLOWMODE_WAIT_15 without rejecting caller', async() => {
    const updates = [];
    const queue = createSlowModeQueue({
      safetyMarginMs: 300,
      onQueueUpdate: (info) => updates.push(info)
    });

    let attempt = 0;
    const execute = vi.fn(() => {
      attempt += 1;
      if(attempt === 1) {
        return Promise.reject({type: 'SLOWMODE_WAIT_15'});
      }
      return Promise.resolve('accepted');
    });

    let settled = false;
    const p = queue.enqueue({
      peerId: -888,
      key: 'm1',
      getCooldownMs: () => 15_000,
      execute
    }).then((val) => {
      settled = true;
      return val;
    });

    // Flush first rejection microtask
    await Promise.resolve();
    await Promise.resolve();

    expect(execute).toHaveBeenCalledTimes(1);
    expect(settled).toBe(false);
    expect(queue.getPendingCount(-888)).toBe(1);
    expect(updates.some((u) => u.key === 'm1' && u.sendAtMs === Date.now() + 15_300 && u.position === 1)).toBe(true);

    await vi.advanceTimersByTimeAsync(15_299);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await expect(p).resolves.toBe('accepted');
    expect(execute).toHaveBeenCalledTimes(2);
    expect(settled).toBe(true);
  });

  it('cancels a queued message cleanly without sending it and lets the next proceed', async() => {
    const queue = createSlowModeQueue({safetyMarginMs: 300});
    const peerId = -900;
    const getCooldownMs = () => 10_000;

    const exec1 = vi.fn(() => Promise.resolve('one'));
    const exec2 = vi.fn(() => Promise.resolve('two'));
    const exec3 = vi.fn(() => Promise.resolve('three'));

    const p1 = queue.enqueue({peerId, key: 'm1', getCooldownMs, execute: exec1});
    const p2 = queue.enqueue({peerId, key: 'm2', getCooldownMs, execute: exec2});
    const p3 = queue.enqueue({peerId, key: 'm3', getCooldownMs, execute: exec3});

    await expect(p1).resolves.toBe('one');
    expect(queue.getPendingCount(peerId)).toBe(2);

    expect(queue.cancel(peerId, 'm2')).toBe(true);
    await expect(p2).resolves.toBeUndefined();
    expect(queue.getPendingCount(peerId)).toBe(1);

    await vi.advanceTimersByTimeAsync(10_300);
    await expect(p3).resolves.toBe('three');
    expect(exec2).not.toHaveBeenCalled();
    expect(exec3).toHaveBeenCalledTimes(1);
    expect(queue.getPendingCount(peerId)).toBe(0);
  });

  it('clears the scheduled timer when the last pending entry is cancelled', () => {
    const clearTimer = vi.fn(clearTimeout);
    const queue = createSlowModeQueue({safetyMarginMs: 300, clearTimer});
    const exec = vi.fn(() => Promise.resolve('ok'));

    queue.enqueue({
      peerId: -901,
      key: 'only',
      waitUntilMs: Date.now() + 10_000,
      getCooldownMs: () => 10_000,
      execute: exec
    });

    expect(queue.getPendingCount(-901)).toBe(1);
    expect(queue.cancel(-901, 'only')).toBe(true);
    expect(clearTimer).toHaveBeenCalled();
    expect(queue.getPendingCount(-901)).toBe(0);
    vi.advanceTimersByTime(20_000);
    expect(exec).not.toHaveBeenCalled();
  });

  it('rejects non-slow-mode errors normally without stalling subsequent queued messages', async() => {
    const queue = createSlowModeQueue({safetyMarginMs: 300});
    const peerId = -950;
    const forbiddenError = {type: 'CHAT_WRITE_FORBIDDEN'};

    const exec1 = vi.fn(() => Promise.reject(forbiddenError));
    const exec2 = vi.fn(() => Promise.resolve('second-ok'));

    const p1 = queue.enqueue({peerId, key: 'm1', getCooldownMs: () => 10_000, execute: exec1});
    const p2 = queue.enqueue({peerId, key: 'm2', getCooldownMs: () => 10_000, execute: exec2});

    await expect(p1).rejects.toBe(forbiddenError);
    await expect(p2).resolves.toBe('second-ok');
    expect(exec2).toHaveBeenCalledTimes(1);
  });

  it('keeps queues isolated per peer', async() => {
    const queue = createSlowModeQueue({safetyMarginMs: 300});
    const execA = vi.fn(() => Promise.resolve('A'));
    const execB = vi.fn(() => Promise.resolve('B'));

    const pA = queue.enqueue({
      peerId: -1,
      key: 'a1',
      waitUntilMs: Date.now() + 10_000,
      getCooldownMs: () => 10_000,
      execute: execA
    });
    const pB = queue.enqueue({
      peerId: -2,
      key: 'b1',
      waitUntilMs: 0,
      getCooldownMs: () => 0,
      execute: execB
    });

    expect(execA).not.toHaveBeenCalled();
    expect(execB).toHaveBeenCalledTimes(1);
    await expect(pB).resolves.toBe('B');

    await vi.advanceTimersByTimeAsync(10_300);
    await expect(pA).resolves.toBe('A');
  });
});

describe('AppMessagesManager slow-mode integration', () => {
  const CHAT_ID = 4242;
  const PEER_ID = CHAT_ID.toPeerId(true);
  const USER_PEER_ID = (1234).toPeerId(false);

  function createTestManager({chat, chatFull, invokeApiAfter} = {}) {
    const manager = new AppMessagesManager();
    const storage = Object.assign(new Map(), {
      peerId: PEER_ID,
      type: 'history',
      key: `${PEER_ID}_history`
    });
    const historyStorage = {
      _maxId: 0,
      count: 0,
      history: new SlicedArray(),
      type: 'history',
      key: `history_${PEER_ID}`
    };
    const dispatchEvent = vi.fn();
    const log = Object.assign(() => {}, {
      bindPrefix: () => log,
      error: vi.fn()
    });
    let nextTempId = 1;

    Object.assign(manager, ((__m) => { mockBackend({peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}, messages: {...__m.appDraftsManager}, session: {...__m.apiManager, ...(__m.apiManager?.getBaseDcId ? {getPrimaryEndpointId: __m.apiManager.getBaseDcId} : {}), ...__m.apiUpdatesManager, ...(__m.apiUpdatesManager?.attach ? {attachUpdates: __m.apiUpdatesManager.attach} : {}), ...(__m.apiUpdatesManager?.forceGetDifference ? {syncUpdates: __m.apiUpdatesManager.forceGetDifference} : {}), ...(__m.apiUpdatesManager?.processUpdateMessage ? {processUpdate: __m.apiUpdatesManager.processUpdateMessage} : {}), ...__m.rootScope, ...__m.timeManager}, dialogs: {...__m.dialogsStorage}}); return __m; })({
      historiesStorage: {[PEER_ID]: historyStorage},
      messagesStorageByPeerId: {[PEER_ID]: storage},
      appPeersManager: {
        peerId: (999).toPeerId(false),
        getPeerMigratedTo: () => undefined,
        getInputPeerById: (id) => ({_: 'inputPeerChannel', channel_id: id.toChatId(), access_hash: '1'}),
        isChannel: (id) => id.isAnyChat(),
        isAnyGroup: (id) => id.isAnyChat(),
        isBotforum: () => false,
        canManageDirectMessages: () => false
      },
      appChatsManager: {
        getChat: () => chat || {_: 'channel', id: CHAT_ID, pFlags: {slowmode_enabled: true}}
      },
      appProfileManager: {
        getCachedFullChat: () => chatFull
      },
      appDraftsManager: {
        clearDraft: vi.fn()
      },
      apiManager: {
        getConfig: () => Promise.resolve({message_length_max: 4096}),
        getAppConfig: () => Promise.resolve({}),
        invokeApiAfter: invokeApiAfter || vi.fn(() => Promise.resolve({_: 'updates', updates: []}))
      },
      apiUpdatesManager: {
        processUpdateMessage: vi.fn(),
        processLocalUpdate: vi.fn(),
        processPaidMessageUpdate: vi.fn()
      },
      repayRequestHandler: {
        tryRegisterRequest: () => undefined
      },
      dialogsStorage: {
        getDialogOnly: () => undefined,
        getAnyDialog: () => undefined
      },
      rootScope: {
        myId: (999).toPeerId(false),
        dispatchEvent
      },
      timeManager: {
        getServerTimeOffset: () => 0
      },
      log
    }));

    manager.getEphemeralSendContext = () => undefined;
    manager.generateOutgoingMessage = (peerId) => {
      const id = nextTempId++;
      let resolvePromise, rejectPromise;
      const promise = new Promise((res, rej) => {
        resolvePromise = res;
        rejectPromise = rej;
      });
      promise.resolve = resolvePromise;
      promise.reject = rejectPromise;
      return {
        _: 'message',
        id,
        mid: id,
        peerId,
        random_id: `rnd_${id}`,
        pFlags: {out: true, is_outgoing: true},
        date: (Date.now() / 1000) | 0,
        message: '',
        promise
      };
    };
    manager.generateOutgoingWebPage = () => ({});
    manager.getInputEntities = () => undefined;
    manager.getHistoryStorage = () => historyStorage;
    manager.getHistoryMessagesStorage = () => storage;
    manager.getMessagePeer = (msg) => msg.peerId;
    manager.getMonoforumThreadId = () => undefined;
    manager.saveMessages = (msgs) => {
      for(const msg of msgs) {
        storage.set(msg.mid, msg);
      }
    };
    manager.setDialogTopMessage = vi.fn();
    manager.updateMessageContextForInserting = vi.fn();
    manager.onMessagesSendError = vi.fn();
    manager.rejectPendingMessageCallbacks = vi.fn();
    manager.handleReleasingMessage = vi.fn();
    manager.deleteMessageFromStorage = vi.fn((s, id) => s.delete(id));
    manager.deletePendingTopMsg = vi.fn();

    return {manager, dispatchEvent, storage};
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('computes slow-mode peer info for regular members and bypasses for admins/creators/DMs', () => {
    const nextSendSec = Math.floor(Date.now() / 1000) + 12;
    const {manager: memberManager} = createTestManager({
      chat: {_: 'channel', id: CHAT_ID, pFlags: {slowmode_enabled: true}},
      chatFull: {slowmode_seconds: 10, slowmode_next_send_date: nextSendSec}
    });
    expect(memberManager.getSlowModePeerInfo(PEER_ID)).toEqual({
      waitUntilMs: nextSendSec * 1000,
      cooldownMs: 10_000
    });
    expect(memberManager.getSlowModePeerInfo(USER_PEER_ID)).toEqual({
      waitUntilMs: 0,
      cooldownMs: 0
    });

    const {manager: adminManager} = createTestManager({
      chat: {_: 'channel', id: CHAT_ID, admin_rights: {_: 'chatAdminRights'}, pFlags: {slowmode_enabled: true}},
      chatFull: {slowmode_seconds: 10, slowmode_next_send_date: nextSendSec}
    });
    expect(adminManager.getSlowModePeerInfo(PEER_ID)).toEqual({waitUntilMs: 0, cooldownMs: 0});

    const {manager: creatorManager} = createTestManager({
      chat: {_: 'channel', id: CHAT_ID, pFlags: {slowmode_enabled: true, creator: true}},
      chatFull: {slowmode_seconds: 10, slowmode_next_send_date: nextSendSec}
    });
    expect(creatorManager.getSlowModePeerInfo(PEER_ID)).toEqual({waitUntilMs: 0, cooldownMs: 0});
  });

  it('queues sendText messages in FIFO order, emits slowmode_queue_update, retries SLOWMODE_WAIT, and supports cancelPendingMessage', async() => {
    let firstAttempt = true;
    const sentTexts = [];
    const invokeApiAfter = vi.fn((_method, params) => {
      if(params.message === 'first' && firstAttempt) {
        firstAttempt = false;
        return Promise.reject({type: 'SLOWMODE_WAIT_15'});
      }
      sentTexts.push(params.message);
      return Promise.resolve({_: 'updates', updates: []});
    });

    const {manager, dispatchEvent, storage} = createTestManager({
      chatFull: {slowmode_seconds: 10, slowmode_next_send_date: 0},
      invokeApiAfter
    });

    const p1 = manager.sendText({peerId: PEER_ID, text: 'first'});
    const p2 = manager.sendText({peerId: PEER_ID, text: 'second'});
    const p3 = manager.sendText({peerId: PEER_ID, text: 'third'});

    // Allow checkSendOptions microtasks & first attempt rejection to settle
    await vi.advanceTimersByTimeAsync(0);

    // All 3 optimistic messages are immediately created in storage
    expect(storage.size).toBe(3);
    // SLOWMODE_WAIT_15 did NOT mark message 1 as errored
    expect(manager.onMessagesSendError).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({type: 'SLOWMODE_WAIT_15'}), expect.anything());
    // slowmode_queue_update dispatched with sendAtMs > now
    expect(dispatchEvent).toHaveBeenCalledWith('slowmode_queue_update', expect.objectContaining({
      peerId: PEER_ID,
      mid: 1,
      position: 1
    }));

    // Cancel second queued message before it sends
    expect(manager.cancelPendingMessage('rnd_2')).toBe(true);
    await expect(p2).resolves.toBeUndefined();

    // Advance 15.3s -> 'first' retries and succeeds
    await vi.advanceTimersByTimeAsync(15_300);
    await expect(p1).resolves.toBeUndefined();
    expect(sentTexts).toEqual(['first']);

    // Advance 10.3s -> 'third' sends (skipping cancelled 'second')
    await vi.advanceTimersByTimeAsync(10_300);
    await expect(p3).resolves.toBeUndefined();
    expect(sentTexts).toEqual(['first', 'third']);
  });
});

describe('ChatInput.showSlowModeTooltipIfNeeded', () => {
  it('allows queueing instead of blocking sends when slow mode is enabled', async() => {
    if(typeof window.matchMedia !== 'function') {
      window.matchMedia = vi.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn()
      }));
    }
    const {default: ChatInput} = await import('@components/chat/input');
    const getChatFull = vi.fn(() => Promise.resolve({
      slowmode_seconds: 30,
      slowmode_next_send_date: Math.floor(Date.now() / 1000) + 25
    }));
    const managers = ((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
      appChatsManager: {
        getChat: vi.fn(() => Promise.resolve({_: 'channel', pFlags: {slowmode_enabled: true}}))
      },
      appProfileManager: {
        getChatFull
      },
      appMessagesManager: {
        hasOutgoingMessage: vi.fn(() => Promise.resolve(true))
      }
    });

    const blocked = await ChatInput.showSlowModeTooltipIfNeeded({
      peerId: (9001).toPeerId(true),
      managers,
      element: document.createElement('button'),
      container: document.createElement('div'),
      sendingFew: true,
      textOverflow: true,
      emoticonsDropdown: {setIgnoreMouseOut: vi.fn()}
    });

    expect(blocked).toBe(false);
    expect(getChatFull).toHaveBeenCalledWith(9001);
  }, 20000);
});

describe('slow-mode hourglass queue badge and hover tooltip', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  function createBubbleWithTime() {
    const bubble = document.createElement('div');
    bubble.className = 'bubble is-out is-outgoing';
    const timeSpan = document.createElement('span');
    timeSpan.className = 'time';
    const timeInner = document.createElement('div');
    timeInner.className = 'time-inner';
    timeSpan.append(timeInner);
    bubble.append(timeSpan);
    bubble.timeSpan = timeSpan;
    document.body.append(bubble);
    return {bubble, timeSpan, timeInner};
  }

  it('renders hourglass queue badge, shows live countdown + position tooltip on hover, and cleans up on send', () => {
    const {bubble, timeSpan, timeInner} = createBubbleWithTime();
    const sendAtMs = Date.now() + 12_000;

    applySlowModeQueueBadge(bubble, timeSpan, {sendAtMs, position: 2});

    expect(bubble.classList.contains('is-slowmode-queued')).toBe(true);
    const outerBadge = timeSpan.querySelector(':scope > .time-slowmode-queue');
    const innerBadge = timeInner.querySelector(':scope > .time-slowmode-queue');
    expect(outerBadge).not.toBeNull();
    expect(innerBadge).not.toBeNull();
    expect(innerBadge.classList.contains('time-ugram-history')).toBe(true);
    expect(innerBadge.querySelector('.time-ugram-history-icon')).not.toBeNull();
    expect(innerBadge.title).toContain('Queued for slow mode');
    expect(innerBadge.title).toContain('Sending in 12s');
    expect(innerBadge.title).toContain('Position #2 in queue');

    // Hover opens .ugram-history-tooltip
    innerBadge.dispatchEvent(new MouseEvent('mouseenter'));
    const tooltip = document.body.querySelector('.ugram-history-tooltip');
    expect(tooltip).not.toBeNull();
    expect(tooltip.querySelector('.ugram-history-tooltip__title')?.textContent).toBe('Queued for slow mode');
    expect(tooltip.querySelector('.ugram-history-tooltip__diff')?.textContent).toBe('Sending in 12s');
    expect(tooltip.querySelector('.ugram-history-tooltip__time')?.textContent).toBe('Position #2 in queue');

    // Countdown ticks live every second while hovered
    vi.advanceTimersByTime(3000);
    expect(tooltip.querySelector('.ugram-history-tooltip__diff')?.textContent).toBe('Sending in 9s');

    // Queue position update refreshes open tooltip immediately
    applySlowModeQueueBadge(bubble, timeSpan, {sendAtMs, position: 1});
    expect(tooltip.querySelector('.ugram-history-tooltip__time')).toBeNull();

    // Mouseleave hides tooltip
    innerBadge.dispatchEvent(new MouseEvent('mouseleave'));
    expect(document.body.querySelector('.ugram-history-tooltip')).toBeNull();

    // Hover again then clear on send -> removes badge and closes tooltip
    innerBadge.dispatchEvent(new MouseEvent('mouseenter'));
    expect(document.body.querySelector('.ugram-history-tooltip')).not.toBeNull();

    clearSlowModeQueueBadge(bubble, timeSpan);
    expect(bubble.classList.contains('is-slowmode-queued')).toBe(false);
    expect(timeSpan.querySelector('.time-slowmode-queue')).toBeNull();
    expect(timeInner.querySelector('.time-slowmode-queue')).toBeNull();
    expect(document.body.querySelector('.ugram-history-tooltip')).toBeNull();
  });
});
