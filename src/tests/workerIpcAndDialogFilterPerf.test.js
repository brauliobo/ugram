import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  if(typeof globalThis.Worker === 'undefined') {
    globalThis.Worker = class MockWorker {
      addEventListener() {}
      removeEventListener() {}
      postMessage() {}
      terminate() {}
    };
  }
});

import '@helpers/peerIdPolyfill';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import {ApiManagerProxy} from '@lib/apiManagerProxy';
import {createOnMirrorTask, createProcessMirrorTaskMap} from '@lib/apiManagerProxy/mirrors';
import {AppMessagesManager} from '@appManagers/appMessagesManager';
import DialogsStorage from '@lib/storages/dialogs';
import {joinDeepPath} from '@helpers/object/setDeepProperty';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';

function createProxyHarness(mirrors = {}) {
  const proxy = Object.create(ApiManagerProxy.prototype);
  proxy.mirrors = {
    state: {},
    peers: {},
    dialogs: {},
    messages: {},
    groupedMessages: {},
    ...mirrors
  };
  proxy.processMirrorTaskMap = createProcessMirrorTaskMap(proxy);
  return proxy;
}

describe('Worker IPC message mirror batching, notify_peer_type_settings, and dialogsStorage filter indexing', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('batches message mirrors per microtask, skips temp storage, batches flushStoragesByPeerId, and syncs legacy 0_history on receiver', async() => {
    const invokeVoid = vi.fn();
    vi.spyOn(MTProtoMessagePort, 'getInstance').mockReturnValue({invokeVoid});

    const manager = Object.create(AppMessagesManager.prototype);
    manager.messagesStorageByPeerId = {};
    manager.scheduledMessagesStorage = {};
    manager.historiesStorage = {};
    manager.searchesStorage = {};
    manager.threadsStorage = {};
    manager.pendingAfterMsgs = {};
    manager.pendingTopMsgs = {};
    manager.pinnedMessages = {};
    manager.references = {};
    manager.needSingleMessages = new Map();
    manager.ephemeralMidsByPeerId = new Map();
    manager.ephemeralCallbackTopicHints = new Map();
    manager.pendingEphemeralMessages = new Map();
    manager.schedulePendingEphemeralMessagesTimeout = vi.fn();
    manager.dialogsStorage = {flushForumTopicsCache: vi.fn()};
    manager.appPeersManager = {isChannel: () => false};
    manager.getAccountNumber = () => getCurrentAccount();

    const peerId = 4242;
    const tempStorage = manager.createMessageStorage(peerId, 'temp');
    manager.setMessageToStorage(tempStorage, {_: 'message', id: 1, mid: 1, peerId, pFlags: {}});
    await Promise.resolve();
    expect(invokeVoid).not.toHaveBeenCalled();
    expect(manager.getGlobalHistoryMessagesStorage().size).toBe(0);

    // Save 5 legacy DM messages + 1 ephemeral message -> 1 batched mirror IPC (not 10+ individual IPCs)
    const peerStorage = manager.getHistoryMessagesStorage(peerId);
    const msgs = Array.from({length: 5}, (_, idx) => ({
      _: 'message',
      id: idx + 10,
      mid: idx + 10,
      peerId,
      grouped_id: idx < 2 ? 'grp1' : undefined,
      pFlags: {}
    }));
    const ephemeralMsg = {
      _: 'message',
      id: 99,
      mid: 99,
      peerId,
      ephemeral_id: 'eph-99',
      pFlags: {ephemeral: true}
    };
    msgs.forEach((m) => manager.setMessageToStorage(peerStorage, m));
    manager.setMessageToStorage(peerStorage, ephemeralMsg);

    expect(manager.getGlobalHistoryMessagesStorage().size).toBe(5);
    expect(invokeVoid).toHaveBeenCalledTimes(0);

    await Promise.resolve();
    expect(invokeVoid).toHaveBeenCalledTimes(1);
    const [, mirrorPayload] = invokeVoid.mock.calls[0];
    expect(mirrorPayload.name).toBe('messages');
    expect(mirrorPayload.batch).toBe(true);
    expect(Object.keys(mirrorPayload.value)).toHaveLength(6);
    expect(Object.keys(mirrorPayload.value).some((k) => k.startsWith('0_history'))).toBe(false);

    // Receiver applies batch in a single pass and syncs legacy messages into 0_history
    const proxy = createProxyHarness();
    const onMirrorTask = createOnMirrorTask(proxy);
    onMirrorTask(mirrorPayload);

    expect(proxy.mirrors.messages[`${peerId}_history`][10]).toEqual(msgs[0]);
    expect(proxy.mirrors.messages['0_history'][10]).toEqual(msgs[0]);
    expect(proxy.mirrors.messages[`${peerId}_history`][99]).toEqual(ephemeralMsg);
    expect(proxy.mirrors.messages['0_history'][99]).toBeUndefined();
    expect(proxy.mirrors.groupedMessages.grp1.size).toBe(2);

    // Single deletion cleans peer history, 0_history, and groupedMessages
    invokeVoid.mockClear();
    manager.deleteMessageFromStorage(peerStorage, 10);
    await Promise.resolve();
    expect(invokeVoid).toHaveBeenCalledTimes(1);
    const [, deletePayload] = invokeVoid.mock.calls[0];
    expect(deletePayload.batch).toBeUndefined();
    expect(deletePayload.key).toBe(joinDeepPath(`${peerId}_history`, 10));
    onMirrorTask(deletePayload);
    expect(proxy.mirrors.messages[`${peerId}_history`][10]).toBeUndefined();
    expect(proxy.mirrors.messages['0_history'][10]).toBeUndefined();
    expect(proxy.mirrors.groupedMessages.grp1.size).toBe(1);

    // flushStoragesByPeerId batches all remaining globalStorage deletions into 1 IPC
    invokeVoid.mockClear();
    manager.flushStoragesByPeerId(peerId);
    await Promise.resolve();
    expect(invokeVoid).toHaveBeenCalledTimes(1);
    const [, flushPayload] = invokeVoid.mock.calls[0];
    expect(flushPayload.name).toBe('messages');
    expect(flushPayload.batch).toBe(true);
    onMirrorTask(flushPayload);
    expect(proxy.mirrors.messages['0_history'][11]).toBeUndefined();
    expect(proxy.mirrors.messages['0_history'][14]).toBeUndefined();
  });

  it('replaces notify_peer_type_settings broadcast storm with a single dialogs_multiupdate for inherited peers only', () => {
    const listeners = new Map();
    const dispatched = [];
    const manager = new AppMessagesManager();
    manager.rootScope = {
      addEventListener: (name, fn) => {
        listeners.set(name, fn);
      },
      dispatchEvent: (name, payload) => {
        dispatched.push({name, payload});
      }
    };
    manager.apiUpdatesManager = {addMultipleEventsListeners: vi.fn()};
    manager.appStateManager = {getState: () => Promise.resolve({})};
    manager.appNotificationsManager = {
      isMuted: (s) => !!(s?.silent || (s?.mute_until && s.mute_until > 0))
    };
    manager.appPeersManager = {
      isBroadcast: () => false,
      isAnyGroup: (peerId) => peerId < 0
    };
    manager.appCommunitiesManager = {recomputeCommunityDialogByPeer: vi.fn()};
    manager.rehydrateOfflineOutbox = () => Promise.resolve();

    const inheritedUser1 = {_: 'dialog', peerId: (101).toPeerId(false), notify_settings: {_: 'peerNotifySettings'}};
    const inheritedUser2 = {_: 'dialog', peerId: (102).toPeerId(false), notify_settings: {_: 'peerNotifySettings'}};
    const overriddenUser = {_: 'dialog', peerId: (103).toPeerId(false), notify_settings: {_: 'peerNotifySettings', mute_until: 2147483647}};
    const groupDialog = {_: 'dialog', peerId: (-201).toPeerId(true), notify_settings: {_: 'peerNotifySettings'}};

    const processDialogForFilters = vi.fn();
    const prepareDialogUnreadCountModifying = vi.fn(() => vi.fn());
    const flushMirroredDialogs = vi.fn();
    manager.dialogsStorage = {
      clear: vi.fn(),
      getFolderDialogs: (id) => (id === 0 ? [inheritedUser1, overriddenUser, groupDialog] : [inheritedUser2]),
      processDialogForFilters,
      prepareDialogUnreadCountModifying,
      flushMirroredDialogs
    };
    manager.filtersStorage = {clear: vi.fn()};

    vi.useFakeTimers();
    manager.after();

    const handler = listeners.get('notify_peer_type_settings');
    expect(typeof handler).toBe('function');

    handler({key: 'notifyUsers', settings: {_: 'peerNotifySettings', silent: true}});
    expect(dispatched.filter((e) => e.name === 'dialog_notify_settings')).toHaveLength(0);
    expect(dispatched).toHaveLength(1);
    expect(dispatched[0].name).toBe('dialogs_multiupdate');
    expect([...dispatched[0].payload.keys()]).toEqual([101, 102]);
    expect(processDialogForFilters).toHaveBeenCalledTimes(2);
    expect(flushMirroredDialogs).toHaveBeenCalledTimes(1);

    // Unchanged muted state -> 0 work, 0 events
    dispatched.length = 0;
    processDialogForFilters.mockClear();
    handler({key: 'notifyUsers', settings: {_: 'peerNotifySettings', silent: true, show_previews: false}});
    expect(dispatched).toHaveLength(0);
    expect(processDialogForFilters).not.toHaveBeenCalled();
  });

  it('keeps folder.dialogMap in sync in processDialogForFilter and avoids linear scans for non-members', () => {
    const storage = Object.create(DialogsStorage.prototype);
    storage.folders = {};
    storage.dialogs = {};
    storage.appPeersManager = {isBotforum: () => false, peerId: 999};
    storage.filtersStorage = {
      testDialogForFilter: (dialog, filter) => dialog.folder_id === filter.id
    };
    storage.prepareFolderUnreadCountModifyingByDialog = vi.fn();
    storage.generateIndexForDialog = (dialog) => dialog._testIndex;
    storage.getPinnedOrdersByDialog = () => [];
    storage.getPinnedOrders = () => [];

    const folder0Filter = {id: 0, localId: 0, pinnedPeerIds: []};
    const folder1Filter = {id: 1, localId: 1, pinnedPeerIds: []};

    const d1 = {_: 'dialog', peerId: 1, folder_id: 0, pFlags: {}, _testIndex: 300};
    const d2 = {_: 'dialog', peerId: 2, folder_id: 0, pFlags: {}, _testIndex: 200};
    const d3 = {_: 'dialog', peerId: 3, folder_id: 0, pFlags: {}, _testIndex: 100};

    expect(storage.processDialogForFilter(d2, folder0Filter)).toBe(true);
    expect(storage.processDialogForFilter(d3, folder0Filter)).toBe(true);
    expect(storage.processDialogForFilter(d1, folder0Filter)).toBe(true);

    const folder0 = storage.getFolder(0);
    expect(folder0.dialogs.map((d) => d.peerId)).toEqual([1, 2, 3]);
    expect(folder0.dialogMap.size).toBe(3);

    // Non-member in folder 1 returns false without scanning folder1.dialogs
    const folder1 = storage.getFolder(1);
    const findIndexSpy = vi.spyOn(folder1.dialogs, 'findIndex');
    expect(storage.processDialogForFilter(d1, folder1Filter)).toBe(false);
    expect(findIndexSpy).not.toHaveBeenCalled();

    // Re-index d3 to top -> moves cleanly to index 0
    d3._testIndex = 400;
    expect(storage.processDialogForFilter(d3, folder0Filter)).toBe(true);
    expect(folder0.dialogs.map((d) => d.peerId)).toEqual([3, 1, 2]);

    // In-place update at index 0 (still top) -> 0 splices
    const spliceSpy = vi.spyOn(folder0.dialogs, 'splice');
    d3._testIndex = 500;
    expect(storage.processDialogForFilter(d3, folder0Filter)).toBe(true);
    expect(spliceSpy).not.toHaveBeenCalled();
    expect(folder0.dialogs.map((d) => d.peerId)).toEqual([3, 1, 2]);

    // Remove d1 -> updates both dialogs array and dialogMap
    expect(storage.processDialogForFilter(d1, folder0Filter, true)).toBe(true);
    expect(folder0.dialogs.map((d) => d.peerId)).toEqual([3, 2]);
    expect(folder0.dialogMap.has(1)).toBe(false);
    expect(storage.getDialog(1, 0)).toEqual([]);
    expect(storage.getDialog(2, 0)[0]).toBe(d2);
  });
});
