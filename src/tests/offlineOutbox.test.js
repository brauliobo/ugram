import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import SlicedArray from '@helpers/slicedArray';
import EventListenerBase from '@helpers/eventListenerBase';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';
import {setEnvironment} from '@environment/utils';
import {
  OfflineOutbox,
  getOfflineOutbox,
  isTransportOffline,
  resetOfflineOutboxInstances
} from '@/ugram/storage/offlineOutbox';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';
import {AppMessagesManager} from '@appManagers/appMessagesManager';
import {AppNotificationsManager} from '@appManagers/appNotificationsManager';
import {AppReactionsManager} from '@appManagers/appReactionsManager';
import {AppDraftsManager} from '@appManagers/appDraftsManager';

let accountSeq = 100;
function nextTestAccount() {
  return ++accountSeq;
}

class MockRootScope extends EventListenerBase {
  constructor() {
    super();
    this.myId = (1).toPeerId(false);
    this.connectionStatus = {};
    this.premium = false;
  }
}

function createOfflineTestHarness({offline = true, accountNumber = nextTestAccount()} = {}) {
  let isOfflineFlag = offline;
  const rootScope = new MockRootScope();
  rootScope.connectionStatus['NET-2'] = {
    name: 'NET-2',
    dcId: 2,
    status: offline ? ConnectionStatus.Closed : ConnectionStatus.Connected
  };

  const state = {
    maxSeenMsgId: 0,
    notifySettings: {}
  };
  const storageSet = vi.fn(() => Promise.resolve());
  const storageGet = vi.fn((key) => Promise.resolve(state[key]));
  const appStateManager = {
    state,
    getState: vi.fn(() => Promise.resolve(state)),
    pushToState: vi.fn((key, val) => {
      state[key] = val;
      return Promise.resolve();
    }),
    storage: {
      get: storageGet,
      set: storageSet
    }
  };

  const invokeApi = vi.fn(() => Promise.resolve({_: 'updates', updates: []}));
  const invokeApiAfter = vi.fn(() => Promise.resolve({_: 'updates', updates: []}));
  const invokeApiSingle = vi.fn(() => Promise.resolve({_: 'updates', updates: []}));
  const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult ? processResult({_: 'updates', updates: []}) : {_: 'updates', updates: []}));

  const apiManager = {
    baseDcId: 2,
    isOffline: () => isOfflineFlag,
    getConfig: vi.fn(() => {
      if(isOfflineFlag) {
        return new Promise(() => {});
      }
      return Promise.resolve({message_length_max: 4096, forwarded_count_max: 100, edit_time_limit: 172800});
    }),
    getAppConfig: vi.fn(() => {
      if(isOfflineFlag) {
        return new Promise(() => {});
      }
      return Promise.resolve({emojies_send_dice: ['🎲']});
    }),
    getLimit: vi.fn(() => {
      if(isOfflineFlag) {
        return new Promise(() => {});
      }
      return Promise.resolve(5);
    }),
    invokeApi,
    invokeApiAfter,
    invokeApiSingle,
    invokeApiSingleProcess
  };

  const updateListeners = {};
  const localUpdates = [];
  const processedUpdates = [];
  const apiUpdatesManager = {
    updatesState: {},
    addMultipleEventsListeners: vi.fn((map) => {
      for(const [k, fn] of Object.entries(map)) {
        (updateListeners[k] ||= []).push(fn);
      }
    }),
    processLocalUpdate: vi.fn((update) => {
      localUpdates.push(update);
      const list = updateListeners[update._] || [];
      for(const fn of list) {
        fn(update);
      }
    }),
    saveUpdate: vi.fn((update) => {
      localUpdates.push(update);
      const list = updateListeners[update._] || [];
      for(const fn of list) {
        fn(update);
      }
    }),
    processUpdateMessage: vi.fn((updates) => {
      processedUpdates.push(updates);
    }),
    processPaidMessageUpdate: vi.fn()
  };

  const selfUser = {_: 'user', id: 1, first_name: 'Me', pFlags: {self: true}};
  const appUsersManager = {
    getSelf: vi.fn(() => selfUser),
    isBot: vi.fn(() => false),
    getUserInput: vi.fn((id) => ({_: 'inputUser', user_id: id, access_hash: '0'})),
    forceUserOnline: vi.fn()
  };

  const appChatsManager = {
    isForum: vi.fn(() => false),
    isMonoforum: vi.fn(() => false),
    getChat: vi.fn((id) => ({_: 'chat', id, pFlags: {creator: true}})),
    getChannelInput: vi.fn((id) => ({_: 'inputChannel', channel_id: id, access_hash: '0'})),
    hasRights: vi.fn(() => true)
  };

  const appPeersManager = {
    peerId: (1).toPeerId(false),
    getPeerMigratedTo: vi.fn(() => undefined),
    getPeer: vi.fn((peerId) => ({_: peerId.isUser() ? 'user' : 'channel', id: peerId.isUser() ? peerId.toUserId() : peerId.toChatId(), pFlags: {}})),
    isBroadcast: vi.fn(() => false),
    isChannel: vi.fn((peerId) => peerId.isAnyChat()),
    isMegagroup: vi.fn(() => false),
    isForum: vi.fn(() => false),
    isBotforum: vi.fn(() => false),
    isMonoforum: vi.fn(() => false),
    canManageDirectMessages: vi.fn(() => false),
    canManageBotforumTopics: vi.fn(() => false),
    isAnyChat: vi.fn((peerId) => peerId.isAnyChat()),
    isAnyGroup: vi.fn(() => false),
    isPeerPublic: vi.fn(() => true),
    isPeerRestricted: vi.fn(() => false),
    noForwards: vi.fn(() => false),
    getOutputPeer: vi.fn((peerId) => peerId.isUser() ?
      {_: 'peerUser', user_id: peerId.toUserId()} :
      {_: 'peerChannel', channel_id: peerId.toChatId()}),
    getInputPeerById: vi.fn((peerId) => peerId.isUser() ?
      {_: 'inputPeerUser', user_id: peerId.toUserId(), access_hash: 'hash'} :
      {_: 'inputPeerChannel', channel_id: peerId.toChatId(), access_hash: 'hash'}),
    getInputDialogPeerById: vi.fn((peerId) => ({
      _: 'inputDialogPeer',
      peer: peerId.isUser() ?
        {_: 'inputPeerUser', user_id: peerId.toUserId(), access_hash: 'hash'} :
        {_: 'inputPeerChannel', channel_id: peerId.toChatId(), access_hash: 'hash'}
    })),
    getDialogPeer: vi.fn((peerId) => ({
      _: 'dialogPeer',
      peer: peerId.isUser() ?
        {_: 'peerUser', user_id: peerId.toUserId()} :
        {_: 'peerChannel', channel_id: peerId.toChatId()}
    })),
    getPeerId: vi.fn((peer) => {
      if(typeof peer === 'number') {
        return peer;
      }
      if(!peer) {
        return 0;
      }
      if(peer.user_id !== undefined) {
        return Number(peer.user_id).toPeerId(false);
      }
      if(peer.channel_id !== undefined) {
        return Number(peer.channel_id).toPeerId(true);
      }
      if(peer.chat_id !== undefined) {
        return Number(peer.chat_id).toPeerId(true);
      }
      return 0;
    }),
    getPeerString: vi.fn((peerId) => String(peerId))
  };

  const dialogsMap = new Map();
  const dialogsStorage = {
    getDialogOnly: vi.fn((peerId) => dialogsMap.get(peerId)),
    getAnyDialog: vi.fn((peerId) => dialogsMap.get(peerId)),
    getDialogFilterId: vi.fn((d) => d?.folder_id ?? 0),
    getVisiblePinnedCount: vi.fn(() => 0),
    getFolderDialogs: vi.fn(() => Array.from(dialogsMap.values())),
    generateIndexForDialog: vi.fn(),
    pushDialog: vi.fn(),
    setDialogToState: vi.fn(),
    prepareDialogUnreadCountModifying: vi.fn(() => () => {}),
    processDialogForFilters: vi.fn(),
    flushMirroredDialogs: vi.fn(),
    clear: vi.fn()
  };

  let tempSeq = 0;
  const appMessagesIdsManager = {
    generateTempMessageId: vi.fn((topMid) => (topMid || 100) + (++tempSeq) * 0.001),
    generateMessageId: vi.fn((id) => id),
    splitMessageIdsByChannels: vi.fn((mids, channelId) => [[channelId, {mids}]])
  };

  const timeManager = {
    getServerTimeOffset: vi.fn(() => 0)
  };

  const appUgramManager = {
    shouldSuppressReadReceipts: vi.fn(() => false),
    recordMessageEdit: vi.fn(() => Promise.resolve())
  };

  const appProfileManager = {
    getCachedFullChat: vi.fn(() => undefined),
    getCachedFullUser: vi.fn(() => undefined),
    refreshPeerSettingsIfNeeded: vi.fn()
  };

  const appTranslationsManager = {
    hasTriedToTranslateMessage: vi.fn(() => false),
    resetMessageTranslations: vi.fn(),
    clearSummaries: vi.fn()
  };

  const appWebPagesManager = {
    getMessageKeyForPendingWebPage: vi.fn(() => 'k'),
    deleteWebPageFromPending: vi.fn()
  };

  const appPhotosManager = {
    savePhoto: vi.fn((p) => p),
    getPhoto: vi.fn(() => undefined)
  };

  const appDocsManager = {
    saveDoc: vi.fn((d) => d),
    getDoc: vi.fn(() => undefined)
  };

  const thumbsStorage = {
    setCacheContextBlob: vi.fn(),
    deleteCacheContext: vi.fn(),
    getCacheContext: vi.fn(() => ({}))
  };

  const apiFileManager = {
    upload: vi.fn(async({file}) => ({_: 'inputFile', id: '999', parts: 1, name: file.name || 'file.bin', md5_checksum: ''})),
    invokeApiWithReference: vi.fn(({callback}) => callback()),
    cancelDownload: vi.fn()
  };

  const appMessagesManager = new AppMessagesManager();
  const appNotificationsManager = new AppNotificationsManager();
  const appReactionsManager = new AppReactionsManager();
  const appDraftsManager = new AppDraftsManager();

  const sharedDeps = {
    rootScope,
    apiManager,
    apiUpdatesManager,
    appStateManager,
    appUsersManager,
    appChatsManager,
    appPeersManager,
    appMessagesIdsManager,
    appMessagesManager,
    appNotificationsManager,
    appReactionsManager,
    appDraftsManager,
    appProfileManager,
    appUgramManager,
    appTranslationsManager,
    appWebPagesManager,
    appPhotosManager,
    appDocsManager,
    thumbsStorage,
    apiFileManager,
    dialogsStorage,
    timeManager,
    filtersStorage: {clear: vi.fn()},
    referencesStorage: {deleteContext: vi.fn()},
    monoforumDialogsStorage: {checkLastMessageForExistingDialog: vi.fn(), checkPreloadedDraft: vi.fn()}
  };

  for(const mgr of [appMessagesManager, appNotificationsManager, appReactionsManager, appDraftsManager]) {
    mgr.setManagersAndAccountNumber(sharedDeps, accountNumber);
  }

  // Lightweight history storage helper for tests
  const historyStorages = new Map();
  const msgStorages = new Map();
  appMessagesManager.getHistoryStorage = vi.fn((peerId, threadId) => {
    const key = `${peerId}_${threadId || 0}`;
    if(!historyStorages.has(key)) {
      historyStorages.set(key, {
        key,
        history: new SlicedArray(),
        count: 0,
        maxId: 0,
        readMaxId: 0,
        readOutboxMaxId: 0,
        triedToReadMaxId: 0
      });
    }
    return historyStorages.get(key);
  });
  appMessagesManager.getHistoryMessagesStorage = vi.fn((peerId) => {
    const key = `history_${peerId}`;
    if(!msgStorages.has(key)) {
      const map = new Map();
      map.key = key;
      map.type = 'history';
      msgStorages.set(key, map);
    }
    return msgStorages.get(key);
  });
  appMessagesManager.getScheduledMessagesStorage = vi.fn((peerId) => {
    const key = `scheduled_${peerId}`;
    if(!msgStorages.has(key)) {
      const map = new Map();
      map.key = key;
      map.type = 'scheduled';
      msgStorages.set(key, map);
    }
    return msgStorages.get(key);
  });
  appMessagesManager.saveMessages = vi.fn((messages, {storage, isOutgoing} = {}) => {
    for(const m of messages) {
      m.mid = m.mid ?? m.id;
      m.peerId = m.peerId ?? appPeersManager.getPeerId(m.peer_id);
      m.pFlags = m.pFlags || {};
      if(isOutgoing) {
        m.pFlags.is_outgoing = true;
      }
      storage.set(m.mid, m);
    }
  });
  appMessagesManager.getMessageFromStorage = vi.fn((storage, mid) => storage?.get(mid));
  appMessagesManager.deleteMessageFromStorage = vi.fn((storage, mid) => storage?.delete(mid));
  appMessagesManager.setMessageToStorage = vi.fn((storage, msg) => storage?.set(msg.mid, msg));
  appMessagesManager.getMessageByPeer = vi.fn((peerId, mid) => appMessagesManager.getHistoryMessagesStorage(peerId).get(mid));
  appMessagesManager.isEphemeralMessage = vi.fn(() => false);
  appMessagesManager.isEphemeralMessageId = vi.fn(() => false);
  appMessagesManager.getEphemeralSendContext = vi.fn(() => undefined);
  appMessagesManager.stripStaleEphemeralReply = vi.fn();
  appMessagesManager.updateMessageContextForInserting = vi.fn();
  appMessagesManager.updateMessageContextForDeletion = vi.fn();
  appMessagesManager.updateMessageContext = vi.fn();
  appMessagesManager.scheduleHandleNewDialogs = vi.fn();
  appMessagesManager.reloadConversation = vi.fn(() => Promise.resolve());
  appMessagesManager.wrapMessageEntities = vi.fn();
  appMessagesManager.setTyping = vi.fn();

  const setOffline = (value) => {
    isOfflineFlag = value;
    rootScope.connectionStatus['NET-2'] = {
      name: 'NET-2',
      dcId: 2,
      status: value ? ConnectionStatus.Closed : ConnectionStatus.Connected
    };
  };

  return {
    accountNumber,
    rootScope,
    state,
    apiManager,
    apiUpdatesManager,
    apiFileManager,
    appStateManager,
    appMessagesManager,
    appNotificationsManager,
    appReactionsManager,
    appDraftsManager,
    dialogsMap,
    localUpdates,
    processedUpdates,
    updateListeners,
    invokeApi,
    invokeApiAfter,
    invokeApiSingle,
    invokeApiSingleProcess,
    setOffline
  };
}

describe('OfflineOutbox storage & queue primitives', () => {
  afterEach(() => {
    resetOfflineOutboxInstances();
  });

  it('detects offline via apiManager.isOffline, navigator.onLine, and rootScope.connectionStatus', () => {
    expect(isTransportOffline({isOffline: () => true}, {})).toBe(true);
    expect(isTransportOffline({isOffline: () => false}, {
      connectionStatus: {'NET-2': {status: ConnectionStatus.Closed}}
    })).toBe(false);
    expect(isTransportOffline({baseDcId: 2}, {
      connectionStatus: {'NET-2': {status: ConnectionStatus.Closed}}
    })).toBe(true);
    expect(isTransportOffline({baseDcId: 4}, {
      connectionStatus: {'NET-4': {status: ConnectionStatus.TimedOut}}
    })).toBe(true);
    expect(isTransportOffline({baseDcId: 2}, {
      connectionStatus: {'NET-2': {status: ConnectionStatus.Connected}}
    })).toBe(false);
  });

  it('persists queued operations across reloads and resets stale sending items to queued', async() => {
    const accountNumber = nextTestAccount();
    const events = [];
    const rootScope = {dispatchEvent: (name, payload) => events.push({name, payload})};

    const outbox1 = new OfflineOutbox({accountNumber, rootScope, codec: telegramRecordCodec});
    await outbox1.init();
    const op = await outbox1.enqueue({
      kind: 'send_text',
      peerId: 42,
      randomId: '10001',
      tempMid: 100.001,
      payload: {text: 'hello persistent world'}
    });
    // Simulate a crash mid-send by marking status as sending directly in IDB
    const raw = outbox1.ops.get(op.id);
    raw.status = 'sending';
    await outbox1.driver.put(raw);
    outbox1.close();

    // Reload fresh instance pointing to the same account IndexedDB
    const outbox2 = new OfflineOutbox({accountNumber, rootScope, codec: telegramRecordCodec});
    await outbox2.init();
    const reloaded = outbox2.list();
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0].id).toBe(op.id);
    expect(reloaded[0].status).toBe('queued');
    expect(reloaded[0].payload.text).toBe('hello persistent world');
    expect(outbox2.getPendingCount()).toBe(1);
    expect(events.some((e) => e.name === 'ugram_outbox_updated' && e.payload.count === 1)).toBe(true);
    outbox2.close();
  });

  it('coalesces read_history (maxId), send_reaction, mute_peer, toggle_pin_dialog, sync_draft, and edit_message', async() => {
    const outbox = new OfflineOutbox({accountNumber: nextTestAccount(), codec: telegramRecordCodec});
    await outbox.init();

    // read_history keeps maximum maxId even if a lower maxId arrives later
    await outbox.enqueue({kind: 'read_history', coalesceKey: 'read:42:0', peerId: 42, payload: {peerId: 42, maxId: 120}});
    await outbox.enqueue({kind: 'read_history', coalesceKey: 'read:42:0', peerId: 42, payload: {peerId: 42, maxId: 90}});
    await outbox.enqueue({kind: 'read_history', coalesceKey: 'read:42:0', peerId: 42, payload: {peerId: 42, maxId: 155}});

    // send_reaction keeps latest
    await outbox.enqueue({kind: 'send_reaction', coalesceKey: 'reaction:42:10', peerId: 42, payload: {reaction: [{_: 'reactionEmoji', emoticon: '👍'}]}});
    await outbox.enqueue({kind: 'send_reaction', coalesceKey: 'reaction:42:10', peerId: 42, payload: {reaction: [{_: 'reactionEmoji', emoticon: '❤️'}]}});

    // mute_peer keeps latest
    await outbox.enqueue({kind: 'mute_peer', coalesceKey: 'mute:42', peerId: 42, payload: {settings: {mute_until: 2147483647}}});
    await outbox.enqueue({kind: 'mute_peer', coalesceKey: 'mute:42', peerId: 42, payload: {settings: {mute_until: 0}}});

    // sync_draft keeps latest
    await outbox.enqueue({kind: 'sync_draft', coalesceKey: 'draft:42:0', peerId: 42, payload: {draftDate: 100, params: {message: 'v1'}}});
    await outbox.enqueue({kind: 'sync_draft', coalesceKey: 'draft:42:0', peerId: 42, payload: {draftDate: 105, params: {message: 'v2'}}});

    // edit_message preserves originalMessage across multiple offline edits
    await outbox.enqueue({kind: 'edit_message', coalesceKey: 'edit:42:77', peerId: 42, payload: {text: 'edit1', originalMessage: {id: 77, message: 'orig'}}});
    await outbox.enqueue({kind: 'edit_message', coalesceKey: 'edit:42:77', peerId: 42, payload: {text: 'edit2', originalMessage: {id: 77, message: 'edit1'}}});

    const items = outbox.list();
    expect(items).toHaveLength(5);
    expect(items.find((i) => i.kind === 'read_history').payload.maxId).toBe(155);
    expect(items.find((i) => i.kind === 'send_reaction').payload.reaction[0].emoticon).toBe('❤️');
    expect(items.find((i) => i.kind === 'mute_peer').payload.settings.mute_until).toBe(0);
    expect(items.find((i) => i.kind === 'sync_draft').payload.params.message).toBe('v2');
    const editOp = items.find((i) => i.kind === 'edit_message');
    expect(editOp.payload.text).toBe('edit2');
    expect(editOp.payload.originalMessage.message).toBe('orig');
    outbox.close();
  });

  it('flushes metadata ops before message sends in strict FIFO seq order per peer and handles errors', async() => {
    const outbox = new OfflineOutbox({accountNumber: nextTestAccount(), codec: telegramRecordCodec});
    await outbox.init();

    await outbox.enqueue({kind: 'send_text', peerId: 42, randomId: 'r1', tempMid: 10.001, payload: {text: 'first'}});
    await outbox.enqueue({kind: 'read_history', coalesceKey: 'read:42:0', peerId: 42, payload: {maxId: 9}});
    await outbox.enqueue({kind: 'send_text', peerId: 42, randomId: 'r2', tempMid: 10.002, payload: {text: 'second'}});
    await outbox.enqueue({kind: 'send_reaction', coalesceKey: 'reaction:42:9', peerId: 42, payload: {mid: 9}});

    const executed = [];
    const res = await outbox.flush(async(item) => {
      executed.push(`${item.kind}:${item.randomId || item.coalesceKey}`);
      if(item.randomId === 'r2') {
        const err = new Error('CHAT_WRITE_FORBIDDEN');
        err.type = 'CHAT_WRITE_FORBIDDEN';
        throw err;
      }
    });

    expect(executed).toEqual([
      'read_history:read:42:0',
      'send_reaction:reaction:42:9',
      'send_text:r1',
      'send_text:r2'
    ]);
    expect(res.succeeded).toBe(3);
    expect(res.failed).toBe(1);
    const failed = outbox.list({status: 'failed'});
    expect(failed).toHaveLength(1);
    expect(failed[0].randomId).toBe('r2');
    expect(failed[0].error.type).toBe('CHAT_WRITE_FORBIDDEN');

    // Retry failed item
    await outbox.retryFailed(failed[0].id);
    const retryExecuted = [];
    await outbox.flush(async(item) => {
      retryExecuted.push(item.randomId);
    });
    expect(retryExecuted).toEqual(['r2']);
    expect(outbox.list()).toHaveLength(0);
    outbox.close();
  });

  it('keeps items queued and stops peer lane on transient network error', async() => {
    const outbox = new OfflineOutbox({accountNumber: nextTestAccount(), codec: telegramRecordCodec});
    await outbox.init();

    await outbox.enqueue({kind: 'send_text', peerId: 42, randomId: 'r1', tempMid: 1.001, payload: {text: 'm1'}});
    await outbox.enqueue({kind: 'send_text', peerId: 42, randomId: 'r2', tempMid: 1.002, payload: {text: 'm2'}});

    const attempted = [];
    await outbox.flush(async(item) => {
      attempted.push(item.randomId);
      const err = new Error('NETWORK_ERROR');
      err.type = 'NETWORK_ERROR';
      throw err;
    });

    // Stopped at r1 so r2 is never sent out of order
    expect(attempted).toEqual(['r1']);
    expect(outbox.list({status: 'queued'})).toHaveLength(2);
    expect(outbox.list({status: 'failed'})).toHaveLength(0);
    outbox.close();
  });
});

describe('Phase 2 Manager Offline-First Integration', () => {
  beforeEach(() => {
    setEnvironment({
      IMAGE_MIME_TYPES_SUPPORTED: new Set(['image/jpeg', 'image/png', 'image/webp']),
      VIDEO_MIME_TYPES_SUPPORTED: new Set(['video/mp4', 'video/webm'])
    });
    resetOfflineOutboxInstances();
  });

  afterEach(() => {
    resetOfflineOutboxInstances();
  });

  it('queues sendText offline without hanging on cold-start getConfig and replays on state_synchronized with same random_id', async() => {
    const h = createOfflineTestHarness({offline: true});
    const peerId = (42).toPeerId(false);
    await h.appMessagesManager.after();

    await h.appMessagesManager.sendText({peerId, text: 'Hello offline'});

    // No server API called while offline
    expect(h.invokeApiAfter).not.toHaveBeenCalled();
    expect(h.invokeApi).not.toHaveBeenCalled();

    const state = await h.appMessagesManager.getOfflineOutboxState();
    expect(state.count).toBe(1);
    expect(state.items[0].kind).toBe('send_text');
    const savedRandomId = state.items[0].randomId;
    const tempMid = state.items[0].tempMid;
    const localMsg = h.appMessagesManager.getMessageByPeer(peerId, tempMid);
    expect(localMsg.pending).toBe(true);
    expect(localMsg.message).toBe('Hello offline');

    // Reconnect and trigger state_synchronized
    h.setOffline(false);
    h.rootScope.dispatchEvent('state_synchronized');
    await vi.waitFor(() => {
      expect(h.invokeApiAfter).toHaveBeenCalledTimes(1);
    });

    const [method, params] = h.invokeApiAfter.mock.calls[0];
    expect(method).toBe('messages.sendMessage');
    expect(params.message).toBe('Hello offline');
    expect(params.random_id).toBe(savedRandomId);

    const afterState = await h.appMessagesManager.getOfflineOutboxState();
    expect(afterState.count).toBe(0);
    expect(afterState.items).toHaveLength(0);
  });

  it('folds edits into a still-pending offline message and cancels on delete without server RPC', async() => {
    const h = createOfflineTestHarness({offline: true});
    const peerId = (42).toPeerId(false);
    await h.appMessagesManager.after();

    await h.appMessagesManager.sendText({peerId, text: 'Original draft text'});
    let state = await h.appMessagesManager.getOfflineOutboxState();
    const tempMid = state.items[0].tempMid;
    const pendingMsg = h.appMessagesManager.getMessageByPeer(peerId, tempMid);

    // Edit still-pending offline message
    expect(h.appMessagesManager.canMessageBeEdited(pendingMsg, 'text')).toBe(true);
    await h.appMessagesManager.editMessage(pendingMsg, 'Edited while offline');

    expect(h.invokeApi).not.toHaveBeenCalled();
    state = await h.appMessagesManager.getOfflineOutboxState();
    expect(state.items).toHaveLength(1);
    expect(state.items[0].kind).toBe('send_text');
    expect(state.items[0].payload.text).toBe('Edited while offline');
    expect(h.appMessagesManager.getMessageByPeer(peerId, tempMid).message).toBe('Edited while offline');

    // Delete still-pending offline message -> cancels outbox item & removes locally without server RPC
    expect(h.appMessagesManager.canDeleteMessage(pendingMsg)).toBe(true);
    await h.appMessagesManager.deleteMessages(peerId, [tempMid], true);

    expect(h.invokeApi).not.toHaveBeenCalled();
    state = await h.appMessagesManager.getOfflineOutboxState();
    expect(state.items).toHaveLength(0);
    expect(h.appMessagesManager.getMessageByPeer(peerId, tempMid)).toBeUndefined();
  });

  it('handles offline editMessage on server message, rolls back on permanent error, and supports retry/discard', async() => {
    const h = createOfflineTestHarness({offline: true});
    const peerId = (42).toPeerId(false);
    await h.appMessagesManager.after();

    const serverMsg = {
      _: 'message',
      id: 500,
      mid: 500,
      peerId,
      peer_id: {_: 'peerUser', user_id: 42},
      message: 'Before edit',
      date: Math.floor(Date.now() / 1000),
      pFlags: {out: true}
    };
    const storage = h.appMessagesManager.getHistoryMessagesStorage(peerId);
    storage.set(500, serverMsg);
    h.appMessagesManager.onUpdateEditMessage = vi.fn(({message}) => {
      storage.set(message.mid, message);
    });

    await h.appMessagesManager.editMessage(serverMsg, 'After offline edit');
    expect(storage.get(500).message).toBe('After offline edit');
    expect(h.invokeApi).not.toHaveBeenCalled();

    // Permanent RPC error on reconnect -> marks failed & rolls back to originalMessage
    h.invokeApi.mockRejectedValueOnce(Object.assign(new Error('MESSAGE_EDIT_TIME_EXPIRED'), {type: 'MESSAGE_EDIT_TIME_EXPIRED'}));
    h.setOffline(false);
    await h.appMessagesManager.flushOfflineOutbox();

    const failedState = await h.appMessagesManager.getOfflineOutboxState();
    expect(failedState.failedCount).toBe(1);
    expect(storage.get(500).message).toBe('Before edit');

    // Retry succeeds on second attempt
    h.invokeApi.mockResolvedValueOnce({_: 'updates', updates: []});
    const afterRetry = await h.appMessagesManager.retryOfflineOutboxItem(failedState.items[0].id);
    expect(afterRetry.failedCount).toBe(0);
    expect(afterRetry.count).toBe(0);

    // Also test discardOfflineOutboxItem on a failed outgoing message
    h.setOffline(true);
    await h.appMessagesManager.sendText({peerId, text: 'Will fail then discard'});
    const queuedState = await h.appMessagesManager.getOfflineOutboxState();
    const tempMid = queuedState.items[0].tempMid;
    h.invokeApiAfter.mockRejectedValueOnce(Object.assign(new Error('CHAT_WRITE_FORBIDDEN'), {type: 'CHAT_WRITE_FORBIDDEN'}));
    h.setOffline(false);
    await h.appMessagesManager.flushOfflineOutbox();
    const failedSend = await h.appMessagesManager.getOfflineOutboxState();
    expect(failedSend.failedCount).toBe(1);
    const afterDiscard = await h.appMessagesManager.discardOfflineOutboxItem(failedSend.items[0].id);
    expect(afterDiscard.failedCount).toBe(0);
    expect(afterDiscard.items).toHaveLength(0);
    expect(h.appMessagesManager.getMessageByPeer(peerId, tempMid)).toBeUndefined();
  });

  it('handles offline deleteMessages on server message and replays on reconnect', async() => {
    const h = createOfflineTestHarness({offline: true});
    const peerId = (42).toPeerId(false);
    await h.appMessagesManager.after();

    const storage = h.appMessagesManager.getHistoryMessagesStorage(peerId);
    storage.set(600, {_: 'message', id: 600, mid: 600, peerId, pFlags: {out: true}});

    await h.appMessagesManager.deleteMessages(peerId, [600], true);
    expect(h.invokeApi).not.toHaveBeenCalled();
    expect(h.localUpdates.some((u) => u._ === 'updateDeleteMessages' && u.messages.includes(600))).toBe(true);

    h.invokeApi.mockResolvedValueOnce({_: 'messages.affectedMessages', pts: 10, pts_count: 1});
    h.setOffline(false);
    await h.appMessagesManager.flushOfflineOutbox();

    expect(h.invokeApi).toHaveBeenCalledWith('messages.deleteMessages', {revoke: true, id: [600]});
  });

  it('persists attachment blobs in sendFile offline, rehydrates on restart, replays upload, and cleans attachment cache', async() => {
    const accountNumber = nextTestAccount();
    const h1 = createOfflineTestHarness({offline: true, accountNumber});
    const peerId = (42).toPeerId(false);
    await h1.appMessagesManager.after();

    const file = new File(['hello binary'], 'note.txt', {type: 'text/plain'});
    const sent = await h1.appMessagesManager.sendFile({peerId, file, caption: 'Offline file'});
    const savedRandomId = sent.message.random_id;
    const savedTempMid = sent.message.id;

    expect(h1.apiFileManager.upload).not.toHaveBeenCalled();
    const state1 = await h1.appMessagesManager.getOfflineOutboxState();
    expect(state1.items).toHaveLength(1);
    const attachmentKey = state1.items[0].attachmentKeys[0];
    expect(attachmentKey).toBeTruthy();

    // Simulate app restart with fresh manager on same account
    resetOfflineOutboxInstances({clearMemory: false});
    const h2 = createOfflineTestHarness({offline: true, accountNumber});
    await h2.appMessagesManager.after();
    await h2.appMessagesManager.offlineOutboxReadyPromise;

    // Rehydrated into memory storage, history, and pendingByRandomId
    const rehydratedMsg = h2.appMessagesManager.getMessageByPeer(peerId, savedTempMid);
    expect(rehydratedMsg).toBeTruthy();
    expect(rehydratedMsg.pending).toBe(true);
    expect(rehydratedMsg.message).toBe('Offline file');
    expect(h2.appMessagesManager.pendingByRandomId[savedRandomId]).toBeTruthy();

    // Reconnect and flush
    h2.setOffline(false);
    await h2.appMessagesManager.flushOfflineOutbox();

    expect(h2.apiFileManager.upload).toHaveBeenCalledTimes(1);
    expect(h2.invokeApi).toHaveBeenCalledWith('messages.sendMedia', expect.objectContaining({
      random_id: savedRandomId,
      message: 'Offline file'
    }));
    // Attachment blob auto-deleted after successful flush
    const leftoverBlob = await h2.appMessagesManager.getOfflineOutbox().attachments.get(attachmentKey);
    expect(leftoverBlob).toBeUndefined();
  });

  it('queues forwardMessages offline and replays with preserved random_id array', async() => {
    const h = createOfflineTestHarness({offline: true});
    const fromPeerId = (10).toPeerId(false);
    const toPeerId = (42).toPeerId(false);
    await h.appMessagesManager.after();

    h.appMessagesManager.getHistoryMessagesStorage(fromPeerId).set(55, {
      _: 'message',
      id: 55,
      mid: 55,
      peerId: fromPeerId,
      fromId: fromPeerId,
      date: 1700000000,
      message: 'Forward me',
      pFlags: {}
    });

    await h.appMessagesManager.forwardMessages({peerId: toPeerId, fromPeerId, mids: [55]});
    expect(h.invokeApiAfter).not.toHaveBeenCalled();

    const state = await h.appMessagesManager.getOfflineOutboxState();
    expect(state.items).toHaveLength(1);
    expect(state.items[0].kind).toBe('forward_messages');
    const savedRandomIds = state.items[0].payload.randomIds;

    h.setOffline(false);
    await h.appMessagesManager.flushOfflineOutbox();

    expect(h.invokeApiAfter).toHaveBeenCalledWith(
      'messages.forwardMessages',
      expect.objectContaining({id: [55], random_id: savedRandomIds}),
      expect.any(Object)
    );
  });

  it('coalesces offline readHistory without latching readPromise and replays on reconnect', async() => {
    const h = createOfflineTestHarness({offline: true});
    const peerId = (42).toPeerId(false);
    await h.appMessagesManager.after();

    const historyStorage = h.appMessagesManager.getHistoryStorage(peerId);
    historyStorage.maxId = 200;
    historyStorage.readMaxId = 10;

    await h.appMessagesManager.readHistory({peerId, maxId: 50, force: true});
    await h.appMessagesManager.readHistory({peerId, maxId: 120, force: true});
    await h.appMessagesManager.readHistory({peerId, maxId: 80, force: true});

    expect(historyStorage.readPromise).toBeUndefined();
    expect(h.invokeApi).not.toHaveBeenCalled();

    const state = await h.appMessagesManager.getOfflineOutboxState();
    expect(state.items).toHaveLength(1);
    expect(state.items[0].kind).toBe('read_history');
    expect(state.items[0].payload.maxId).toBe(120);

    h.setOffline(false);
    await h.appMessagesManager.flushOfflineOutbox();
    expect(h.invokeApi).toHaveBeenCalledWith('messages.readHistory', expect.objectContaining({max_id: 120}));
  });

  it('handles offline mutePeer, archive, pin, markDialogUnread, sendReaction, and syncDraft + protects newer drafts', async() => {
    const h = createOfflineTestHarness({offline: true});
    const peerId = (42).toPeerId(false);
    h.state.ugramAvailableReactions = [
      {_: 'availableReaction', reaction: '👍', title: 'Like', pFlags: {}}
    ];
    await h.appMessagesManager.after();
    await h.appNotificationsManager.after();
    await h.appReactionsManager.after();
    await h.appDraftsManager.after();

    // Cold-start offline availableReactions works from persisted state
    expect(h.appReactionsManager.getAvailableReactions()).toHaveLength(1);

    const dialog = {_: 'dialog', peerId, top_message: 100, unread_count: 0, folder_id: 0, pFlags: {}};
    h.dialogsMap.set(peerId, dialog);
    h.appMessagesManager.getHistoryMessagesStorage(peerId).set(100, {
      _: 'message',
      id: 100,
      mid: 100,
      peerId,
      peer_id: {_: 'peerUser', user_id: 42},
      pFlags: {}
    });

    // 1. Mute peer offline (twice -> coalesces to latest)
    await h.appMessagesManager.mutePeer({peerId, muteUntil: 2147483647});
    await h.appMessagesManager.mutePeer({peerId, muteUntil: 0});

    // 2. Archive peer offline
    await h.appMessagesManager.editPeerFolders([peerId], 1);

    // 3. Pin dialog offline
    await h.appMessagesManager.setDialogPin({peerId, pinned: true, folderId: 0});

    // 4. Mark dialog unread offline
    await h.appMessagesManager.markDialogUnread({peerId, read: false});

    // 5. Reaction offline (twice -> coalesces)
    await h.appReactionsManager.sendReaction({
      message: h.appMessagesManager.getMessageByPeer(peerId, 100),
      reaction: {_: 'reactionEmoji', emoticon: '👍'}
    });

    // 6. Sync draft offline + verify older server draft does NOT overwrite it
    await h.appDraftsManager.syncDraft({
      peerId,
      localDraft: {_: 'draftMessage', message: 'Fresh offline draft', pFlags: {}},
      saveOnServer: true
    });
    const localDraft = h.appDraftsManager.getDraft(peerId);
    expect(localDraft.message).toBe('Fresh offline draft');

    // Older server updateDraftMessage arrives -> must be ignored!
    const draftUpdateListeners = h.updateListeners.updateDraftMessage || [];
    for(const fn of draftUpdateListeners) {
      fn({
        _: 'updateDraftMessage',
        peer: {_: 'peerUser', user_id: 42},
        draft: {_: 'draftMessage', message: 'Stale server draft', date: localDraft.date - 60, pFlags: {}}
      });
    }
    expect(h.appDraftsManager.getDraft(peerId).message).toBe('Fresh offline draft');

    // No server RPCs executed while offline
    expect(h.invokeApi).not.toHaveBeenCalled();

    // Reconnect and flush all queued metadata ops
    h.setOffline(false);
    await h.appMessagesManager.flushOfflineOutbox();

    const calledMethods = h.invokeApi.mock.calls.map(([method]) => method);
    expect(calledMethods).toContain('account.updateNotifySettings');
    expect(calledMethods).toContain('folders.editPeerFolders');
    expect(calledMethods).toContain('messages.toggleDialogPin');
    expect(calledMethods).toContain('messages.markDialogUnread');
    expect(calledMethods).toContain('messages.sendReaction');
    expect(calledMethods).toContain('messages.saveDraft');

    const finalState = await h.appMessagesManager.getOfflineOutboxState();
    expect(finalState.count).toBe(0);
    expect(finalState.failedCount).toBe(0);
  });
});
