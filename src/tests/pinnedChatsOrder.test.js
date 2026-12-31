import {afterEach, describe, expect, it, vi} from 'vitest';
vi.mock('@lib/appImManager', () => ({
  default: {
    addEventListener: vi.fn(),
    getPeerTyping: vi.fn(),
    isSamePeer: vi.fn(),
    removeEventListener: vi.fn()
  }
}));
vi.mock('@components/communities/communityDialog', () => ({
  attachCommunityChildBadge: vi.fn()
}));
import '@helpers/peerIdPolyfill';
import DialogsStorage, {GLOBAL_FOLDER_ID} from '@lib/storages/dialogs';
import {AppMessagesManager} from '@lib/appManagers/appMessagesManager';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import {
  extractPinnedOrderFromDialogs,
  getPinnedDateByPosition,
  getPinnedIndexByPosition,
  normalizePinnedOrder
} from '@appManagers/utils/dialogs/getDialogPinnedIndex';
import {createDialogsStore, reconcileDialogs} from '@stores/dialogs';
import {createPeersStore} from '@stores/peers';
import {createMirrorHub} from '@lib/apiManagerProxy/mirrorHub';
import {getTelegramProxy, setTelegramProxy} from '@/backends/telegram/transport';
import {
  LocalCacheDb,
  hydrateColdStart,
  persistDialogSnapshot,
  registerLocalCacheCodec,
  resetLocalCacheDbInstances
} from '@/ugram/storage';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';
registerLocalCacheCodec(telegramRecordCodec);
import SortedDialogList from '@components/sortedDialogList';
import {AutonomousDialogListBase} from '@components/autonomousDialogList/base';

let dbSeq = 0;

function makePeer(peerId) {
  if(peerId > 0) {
    return {_: 'peerUser', user_id: peerId};
  }
  return {_: 'peerChannel', channel_id: -peerId};
}

function makeDialog(peerId, {
  pinned = false,
  folderId,
  topMessage = 10,
  date = 1700000000
} = {}) {
  const dialog = {
    _: 'dialog',
    pFlags: pinned ? {pinned: true} : {},
    peer: makePeer(peerId),
    top_message: topMessage,
    read_inbox_max_id: topMessage,
    read_outbox_max_id: topMessage,
    unread_count: 0,
    unread_mentions_count: 0,
    unread_reactions_count: 0,
    unread_poll_votes_count: 0,
    notify_settings: {_: 'peerNotifySettings'},
    _testDate: date
  };
  if(folderId !== undefined) {
    dialog.folder_id = folderId;
  }
  return dialog;
}

function createDialogsHarness({customFilters = []} = {}) {
  const storage = new DialogsStorage();
  const listeners = new Map();
  const messagesByPeer = new Map();
  const historyStorages = new Map();
  const dispatchedEvents = [];
  const pushedState = [];
  const scheduledDialogs = new Map();
  const mirroredPayloads = [];

  const getHistoryStorage = (peerId) => {
    let hs = historyStorages.get(peerId);
    if(!hs) {
      hs = {
        history: {
          slice: Object.assign([], {isEnd: () => false}),
          first: [],
          unshift(mid) {
            this.slice.unshift(mid);
            this.first[0] = mid;
          }
        },
        count: 0
      };
      historyStorages.set(peerId, hs);
    }
    return hs;
  };

  const setTopMessageForPeer = (peerId, mid, date) => {
    let map = messagesByPeer.get(peerId);
    if(!map) {
      map = new Map();
      messagesByPeer.set(peerId, map);
    }
    map.set(mid, {
      _: 'message',
      id: mid,
      mid,
      peerId,
      date,
      pFlags: {}
    });
  };

  const filters = {
    [FOLDER_ID_ALL]: {
      _: 'dialogFilter',
      id: FOLDER_ID_ALL,
      localId: FOLDER_ID_ALL,
      pFlags: {exclude_archived: true},
      pinnedPeerIds: []
    },
    [FOLDER_ID_ARCHIVE]: {
      _: 'dialogFilter',
      id: FOLDER_ID_ARCHIVE,
      localId: FOLDER_ID_ARCHIVE,
      pFlags: {exclude_unarchived: true},
      pinnedPeerIds: []
    }
  };

  for(const filter of customFilters) {
    filters[filter.id] = filter;
  }

  const rootScope = {
    addEventListener(name, cb) {
      let set = listeners.get(name);
      if(!set) {
        set = new Set();
        listeners.set(name, set);
      }
      set.add(cb);
    },
    dispatchEvent(name, ...args) {
      dispatchedEvents.push({name, args});
      const set = listeners.get(name);
      if(set) {
        for(const cb of set) {
          cb(...args);
        }
      }
    }
  };

  Object.assign(storage, {
    log: Object.assign(vi.fn(), {error: vi.fn(), warn: vi.fn()}),
    appPeersManager: {
      peerId: 91118049,
      isChannel: (peerId) => peerId < 0,
      isBotforum: () => false,
      isForum: () => false,
      isBroadcast: () => false,
      getPeerId: (peer) => (peer._ === 'peerUser' ? peer.user_id : -(peer.channel_id ?? peer.chat_id)),
      getPeerSearchText: (peerId) => String(peerId),
      getPeer: (peerId) => ({id: peerId})
    },
    appUsersManager: {
      isDeleted: () => false
    },
    appChatsManager: {
      getChat: () => ({_: 'channel', pFlags: {}})
    },
    appMessagesIdsManager: {
      generateMessageId: (id) => id
    },
    appMessagesManager: {
      pendingTopMsgs: {},
      newUpdatesAfterReloadToHandle: {},
      migratedFromTo: {},
      migratedToFrom: {},
      getUpdateAfterReloadKey: (peerId, key) => `${peerId}_${key ?? ''}`,
      getMessageByPeer: (peerId, mid) => messagesByPeer.get(peerId)?.get(mid),
      getHistoryStorage,
      getHistoryMessagesStorage: (peerId) => messagesByPeer.get(peerId) || new Map(),
      getMessageFromStorage: (map, mid) => map?.get?.(mid),
      getDialogUnreadCount: (dialog) => dialog.unread_count || 0,
      mergeReplyKeyboard: () => false,
      insertChannelJoinedService: () => {},
      saveMessages: (msgs) => {
        for(const msg of msgs || []) {
          if(msg) {
            setTopMessageForPeer(msg.peerId, msg.mid ?? msg.id, msg.date);
          }
        }
      },
      saveApiResult: (res) => {
        for(const msg of res?.messages || []) {
          const peerId = msg.peerId ?? (msg.peer_id?._ === 'peerUser' ? msg.peer_id.user_id : -(msg.peer_id?.channel_id ?? msg.peer_id?.chat_id));
          if(peerId) {
            setTopMessageForPeer(peerId, msg.id, msg.date);
          }
        }
      },
      scheduleHandleNewDialogs: vi.fn((peerId, dialog) => {
        scheduledDialogs.set(peerId, dialog);
      }),
      reloadConversation: vi.fn()
    },
    appDraftsManager: {
      saveDraft: ({draft}) => draft,
      addMissedDialogs: () => {}
    },
    appNotificationsManager: {
      savePeerSettings: () => {},
      isPeerLocalMuted: () => false
    },
    appCommunitiesManager: {
      captureCommunityPinState: () => new Map(),
      getChangedCommunityIds: () => new Set(),
      restoreCommunityPinPositions: (order) => order,
      sanitizePinnedDialogsOrder: (order) => order.slice(),
      handlePinnedDialogsOrder: vi.fn(),
      isCommunity: () => false,
      getCollapsedCommunityPeerIds: () => [],
      getCommunityDialogsCount: () => 0
    },
    appStateManager: {
      pushToState: vi.fn((key, value) => {
        pushedState.push({key, value: JSON.parse(JSON.stringify(value))});
      })
    },
    apiUpdatesManager: {
      addChannelState: () => {},
      addMultipleEventsListeners: () => {},
      processLocalUpdate: vi.fn()
    },
    apiManager: {
      invokeApi: vi.fn()
    },
    timeManager: {
      getServerTimeOffset: () => 0
    },
    filtersStorage: {
      getFilters: () => filters,
      getFilter: (id) => filters[id],
      testDialogForFilter: (dialog, filter) => {
        if(!filter) return true;
        if(filter.id === FOLDER_ID_ALL || filter.id === FOLDER_ID_ARCHIVE) {
          return (dialog.folder_id ?? FOLDER_ID_ALL) === filter.id;
        }
        return (
          filter.pinnedPeerIds?.includes(dialog.peerId) ||
          filter.includePeerIds?.includes(dialog.peerId)
        );
      }
    },
    peersStorage: {
      requestPeer: () => {},
      releasePeer: () => {},
      requestPeersForKey: () => {}
    },
    rootScope,
    storage: {
      set: vi.fn(),
      delete: vi.fn(),
      getCache: () => ({})
    },
    dialogsStorage: storage
  });

  storage.clear(true);
  storage.dialogs = {};
  filters[FOLDER_ID_ALL].pinnedPeerIds = storage.getPinnedOrders(FOLDER_ID_ALL);
  filters[FOLDER_ID_ARCHIVE].pinnedPeerIds = storage.getPinnedOrders(FOLDER_ID_ARCHIVE);

  storage.mirrorDialog = vi.fn((dialog) => {
    mirroredPayloads.push({peerId: dialog.peerId, snapshot: Object.assign({}, dialog)});
  });
  storage.flushMirroredDialogs = vi.fn();

  const saveWithDate = (peerId, opts = {}) => {
    const dialog = makeDialog(peerId, opts);
    setTopMessageForPeer(peerId, dialog.top_message, dialog._testDate);
    storage.saveDialog({dialog, ignoreOffsetDate: true});
    return dialog;
  };

  return {
    storage,
    filters,
    rootScope,
    dispatchedEvents,
    pushedState,
    scheduledDialogs,
    mirroredPayloads,
    setTopMessageForPeer,
    saveWithDate
  };
}

describe('pinned chats order — end-to-end consolidation', () => {
  afterEach(async() => {
    vi.restoreAllMocks();
    await resetLocalCacheDbInstances();
  });

  it('computes length-independent monotonic pinned indices', () => {
    expect(getPinnedDateByPosition(0)).toBeGreaterThan(getPinnedDateByPosition(1));
    expect(getPinnedDateByPosition(1)).toBeGreaterThan(getPinnedDateByPosition(2));
    expect(getPinnedIndexByPosition(0)).toBeGreaterThan(getPinnedIndexByPosition(5));
    expect(getPinnedIndexByPosition(50)).toBeGreaterThan(1900000000 * 0x10000);
    expect(normalizePinnedOrder([10, 20, 10, 30, 20])).toEqual([10, 20, 30]);
  });

  it('extracts pinned order ignoring dialogFolder and foreign-folder dialogs', () => {
    const dialogs = [
      {_: 'dialogFolder', pFlags: {}, folder: {_: 'folder', id: 1}},
      makeDialog(-4410093454, {pinned: true}),
      makeDialog(-956680470, {pinned: true}),
      makeDialog(555, {pinned: true, folderId: FOLDER_ID_ARCHIVE}),
      makeDialog(91118049, {pinned: true}),
      makeDialog(777, {pinned: false})
    ];
    const getPeerId = (peer) => (peer._ === 'peerUser' ? peer.user_id : -peer.channel_id);
    expect(extractPinnedOrderFromDialogs(dialogs, {folderId: FOLDER_ID_ALL, getPeerId})).toEqual([
      -4410093454,
      -956680470,
      91118049
    ]);
    expect(extractPinnedOrderFromDialogs(dialogs, {folderId: FOLDER_ID_ARCHIVE, getPeerId})).toEqual([555]);
  });

  it('self-heals drifted state.pinnedOrders[0] from messages.getPinnedDialogs on state_synchronized', async() => {
    const {storage, rootScope, saveWithDate} = createDialogsHarness();

    // Seed drifted persisted order matching the live phoenix.lan bug
    const drifted = [91118049, 6566736341, 1998190488, -956680470, -4410093454, -2348018607];
    storage.getPinnedOrders(FOLDER_ID_ALL).splice(0, 0, ...drifted);
    for(let i = 0; i < drifted.length; ++i) {
      saveWithDate(drifted[i], {pinned: true, date: 1700000000 + i * 10});
    }
    saveWithDate(123456, {pinned: false, date: 1700099999});

    const serverOrder = [-4410093454, -956680470, 91118049, 6566736341, 1998190488, -2348018607];
    storage.apiManager.invokeApi.mockResolvedValue({
      _: 'messages.peerDialogs',
      dialogs: [
        {_: 'dialogFolder', pFlags: {}, folder: {_: 'folder', id: 1}},
        ...serverOrder.map((peerId, idx) => makeDialog(peerId, {pinned: true, topMessage: 20 + idx}))
      ],
      messages: serverOrder.map((peerId, idx) => ({
        _: 'message',
        id: 20 + idx,
        peer_id: makePeer(peerId),
        date: 1700000100 + idx,
        pFlags: {}
      })),
      chats: [],
      users: []
    });

    // Trigger sync (same path called by state_synchronized)
    await storage.syncPinnedDialogs(FOLDER_ID_ALL);

    expect(storage.getPinnedOrders(FOLDER_ID_ALL)).toEqual(serverOrder);
    expect(storage.getFolderDialogs(FOLDER_ID_ALL).map((d) => d.peerId)).toEqual([
      ...serverOrder,
      123456
    ]);

    // Indices strictly descend from top pinned to bottom pinned to unpinned
    const indexes = storage.getFolderDialogs(FOLDER_ID_ALL).map((d) => d.index_0);
    for(let i = 1; i < indexes.length; ++i) {
      expect(indexes[i - 1]).toBeGreaterThan(indexes[i]);
    }

    // state_synchronized listener registered in after() heals archived pins too
    storage.appStateManager.getState = () => Promise.resolve({
      pinnedOrders: {
        [FOLDER_ID_ALL]: drifted.slice(),
        [FOLDER_ID_ARCHIVE]: [802, 801]
      },
      allDialogsLoaded: {}
    });
    storage.appStoragesManager = {
      loadStorage: () => Promise.resolve({results: [], storage: {getCache: () => ({}), set: vi.fn(), delete: vi.fn()}})
    };
    await storage.after();
    storage.apiManager.invokeApi.mockImplementation((method, params) => {
      if(method === 'messages.getPinnedDialogs' && params.folder_id === FOLDER_ID_ARCHIVE) {
        return Promise.resolve({
          _: 'messages.peerDialogs',
          dialogs: [
            makeDialog(-4410093454, {pinned: true}),
            makeDialog(801, {pinned: true, folderId: FOLDER_ID_ARCHIVE}),
            makeDialog(802, {pinned: true, folderId: FOLDER_ID_ARCHIVE})
          ],
          messages: [],
          chats: [],
          users: []
        });
      }
      return Promise.resolve({
        _: 'messages.peerDialogs',
        dialogs: serverOrder.map((peerId) => makeDialog(peerId, {pinned: true})),
        messages: [],
        chats: [],
        users: []
      });
    });

    rootScope.dispatchEvent('state_synchronized');
    await vi.waitFor(() => {
      expect(storage.getPinnedOrders(FOLDER_ID_ALL)).toEqual(serverOrder);
      expect(storage.getPinnedOrders(FOLDER_ID_ARCHIVE)).toEqual([801, 802]);
    });
  });

  it('seeds exact top-to-bottom pinned order from messages.getDialogs for All Chats, Archived, and GLOBAL_FOLDER_ID', async() => {
    const {storage} = createDialogsHarness();
    const manager = new AppMessagesManager();
    const log = Object.assign(vi.fn(), {bindPrefix: () => log, error: vi.fn(), warn: vi.fn()});
    const serverAllPinned = [-4410093454, -956680470, 91118049];
    const serverArchivePinned = [701, 702];

    Object.assign(manager, {
      apiManager: {
        invokeApiSingleProcess: vi.fn(({params, processResult}) => {
          if(params.folder_id === FOLDER_ID_ARCHIVE) {
            return Promise.resolve(processResult({
              _: 'messages.dialogs',
              count: 3,
              dialogs: [
                // Telegram quirk: folder 1 response carries folder 0 pins too
                makeDialog(-4410093454, {pinned: true}),
                makeDialog(701, {pinned: true, folderId: FOLDER_ID_ARCHIVE, topMessage: 1}),
                makeDialog(702, {pinned: true, folderId: FOLDER_ID_ARCHIVE, topMessage: 2}),
                makeDialog(703, {pinned: false, folderId: FOLDER_ID_ARCHIVE, topMessage: 3})
              ],
              messages: [
                {_: 'message', id: 1, peer_id: makePeer(701), date: 100, pFlags: {}},
                {_: 'message', id: 2, peer_id: makePeer(702), date: 200, pFlags: {}},
                {_: 'message', id: 3, peer_id: makePeer(703), date: 300, pFlags: {}}
              ],
              chats: [],
              users: []
            }));
          }
          return Promise.resolve(processResult({
            _: 'messages.dialogs',
            count: 4,
            dialogs: [
              ...serverAllPinned.map((id, i) => makeDialog(id, {pinned: true, topMessage: 10 + i})),
              makeDialog(500, {pinned: false, topMessage: 99})
            ],
            messages: [
              ...serverAllPinned.map((id, i) => ({_: 'message', id: 10 + i, peer_id: makePeer(id), date: 1000 + i, pFlags: {}})),
              {_: 'message', id: 99, peer_id: makePeer(500), date: 9999, pFlags: {}}
            ],
            chats: [],
            users: []
          }));
        })
      },
      appCommunitiesManager: storage.appCommunitiesManager,
      appDraftsManager: storage.appDraftsManager,
      appPeersManager: {
        ...storage.appPeersManager,
        getInputPeerById: vi.fn()
      },
      dialogsStorage: storage,
      timeManager: storage.timeManager,
      log,
      middleware: {get: () => () => true},
      rootScope: storage.rootScope,
      saveApiResult: storage.appMessagesManager.saveApiResult,
      getMessageByPeer: storage.appMessagesManager.getMessageByPeer,
      incrementMaxSeenId: vi.fn(),
      setMessageUnreadByDialog: vi.fn(),
      scheduleHandleNewDialogs: storage.appMessagesManager.scheduleHandleNewDialogs
    });

    // 1. GLOBAL_FOLDER_ID (fillConversations initial load) seeds FOLDER_ID_ALL pinned order
    await manager.getTopMessages({limit: 20, folderId: GLOBAL_FOLDER_ID});
    expect(storage.getPinnedOrders(FOLDER_ID_ALL)).toEqual(serverAllPinned);
    expect(storage.getFolderDialogs(FOLDER_ID_ALL).map((d) => d.peerId)).toEqual([...serverAllPinned, 500]);

    // 2. FOLDER_ID_ARCHIVE seeds FOLDER_ID_ARCHIVE pinned order without leaking folder 0 pins
    await manager.getTopMessages({limit: 20, folderId: FOLDER_ID_ARCHIVE});
    expect(storage.getPinnedOrders(FOLDER_ID_ARCHIVE)).toEqual(serverArchivePinned);
    expect(storage.getFolderDialogs(FOLDER_ID_ARCHIVE).map((d) => d.peerId)).toEqual([701, 702, 703]);
  });

  it('orders custom folder pins by filter.pinned_peers and mirrors index updates on filter_update', () => {
    const pvPinned = [-4978808893, -5204077771, 178220800, 7043624034, 91118049, 6566736341, 1271266957];
    const unpinnedInPvButPinnedInAll = 424242;
    const unpinnedRegular = 313131;
    const pvFilter = {
      _: 'dialogFilter',
      id: 12,
      localId: 3,
      pFlags: {},
      pinnedPeerIds: pvPinned.slice(),
      includePeerIds: [...pvPinned, unpinnedInPvButPinnedInAll, unpinnedRegular],
      excludePeerIds: []
    };

    const {storage, rootScope, mirroredPayloads, saveWithDate} = createDialogsHarness({
      customFilters: [pvFilter]
    });

    // Save in scrambled order with newest dates on bottom-ranked peers
    saveWithDate(unpinnedInPvButPinnedInAll, {pinned: true, date: 1700009000});
    saveWithDate(unpinnedRegular, {pinned: false, date: 1700008000});
    for(let i = pvPinned.length - 1; i >= 0; --i) {
      saveWithDate(pvPinned[i], {pinned: false, date: 1700000000 + i * 100});
    }

    expect(storage.getFolderDialogs(12).map((d) => d.peerId)).toEqual([
      ...pvPinned,
      unpinnedInPvButPinnedInAll,
      unpinnedRegular
    ]);

    // Simulate filter_update reordering pins in Pv (reverse first two pins)
    storage.rootScope.addEventListener('filter_update', (filter) => {
      const dialogs = storage.getCachedDialogs(false);
      let mirrored = false;
      for(let i = 0; i < dialogs.length; ++i) {
        if(storage.processDialogForFilter(dialogs[i], filter)) {
          storage.mirrorDialog(dialogs[i]);
          mirrored = true;
        }
      }
      if(mirrored) {
        storage.flushMirroredDialogs();
      }
    });

    mirroredPayloads.length = 0;
    storage.flushMirroredDialogs.mockClear();
    pvFilter.pinnedPeerIds = [-5204077771, -4978808893, ...pvPinned.slice(2)];
    rootScope.dispatchEvent('filter_update', pvFilter);

    expect(storage.getFolderDialogs(12).map((d) => d.peerId)).toEqual([
      -5204077771,
      -4978808893,
      ...pvPinned.slice(2),
      unpinnedInPvButPinnedInAll,
      unpinnedRegular
    ]);
    expect(mirroredPayloads.map((p) => p.peerId)).toEqual(expect.arrayContaining([-5204077771, -4978808893]));
    expect(storage.flushMirroredDialogs).toHaveBeenCalled();
  });

  it('reordering pins, toggling pins, and receiving new messages never invert pinned order', () => {
    const pvFilter = {
      _: 'dialogFilter',
      id: 12,
      localId: 3,
      pFlags: {},
      pinnedPeerIds: [300, 100],
      includePeerIds: [300, 100, 200, 400],
      excludePeerIds: []
    };
    const {storage, setTopMessageForPeer, saveWithDate} = createDialogsHarness({
      customFilters: [pvFilter]
    });

    const d1 = saveWithDate(100, {pinned: true, topMessage: 1, date: 1000});
    const d2 = saveWithDate(200, {pinned: true, topMessage: 1, date: 2000});
    const d3 = saveWithDate(300, {pinned: true, topMessage: 1, date: 3000});
    const d4 = saveWithDate(400, {pinned: true, topMessage: 1, date: 4000});
    const d5 = saveWithDate(500, {pinned: false, topMessage: 1, date: 5000});

    // Authoritative reorder: [100, 200, 300, 400]
    storage.handleDialogsPinned(FOLDER_ID_ALL, [100, 200, 300, 400]);
    expect(storage.getFolderDialogs(FOLDER_ID_ALL).map((d) => d.peerId)).toEqual([100, 200, 300, 400, 500]);

    // Unpin #3 (300) — previously caused order.length to shrink while #1/#2 kept stale higher indices
    storage.handleDialogTogglePinned(d3, false, FOLDER_ID_ALL, 300);
    expect(storage.getPinnedOrders(FOLDER_ID_ALL)).toEqual([100, 200, 400]);
    expect(d3.pFlags.pinned).toBeUndefined();

    // Receive a brand-new message in #1 (100) AND in lower-ranked #3 (400)
    d1.top_message = 50;
    setTopMessageForPeer(100, 50, 1700090000);
    storage.pushDialog({dialog: d1, ignoreOffsetDate: true});

    d4.top_message = 99;
    setTopMessageForPeer(400, 99, 1700099999);
    storage.pushDialog({dialog: d4, ignoreOffsetDate: true});

    // Exact pinned order MUST remain [100, 200, 400] — neither message moves 100 below 200 nor 400 above 100/200!
    expect(storage.getFolderDialogs(FOLDER_ID_ALL).map((d) => d.peerId)).toEqual([100, 200, 400, 500, 300]);

    // Pin a new chat (500) -> goes strictly to top (#0) without colliding with 100
    storage.handleDialogTogglePinned(d5, true, FOLDER_ID_ALL, 500);
    expect(storage.getPinnedOrders(FOLDER_ID_ALL)).toEqual([500, 100, 200, 400]);
    expect(storage.getFolderDialogs(FOLDER_ID_ALL).map((d) => d.peerId)).toEqual([500, 100, 200, 400, 300]);

    // Reorder via updatePinnedDialogs -> [400, 100] (also unpins 500 and 200)
    storage.onUpdatePinnedDialogs({
      _: 'updatePinnedDialogs',
      folder_id: FOLDER_ID_ALL,
      order: [
        {_: 'dialogPeer', peer: makePeer(400)},
        {_: 'dialogPeer', peer: makePeer(100)}
      ]
    });
    expect(storage.getPinnedOrders(FOLDER_ID_ALL)).toEqual([400, 100]);
    expect(d5.pFlags.pinned).toBeUndefined();
    expect(d2.pFlags.pinned).toBeUndefined();
    expect(storage.getFolderDialogs(FOLDER_ID_ALL).map((d) => d.peerId).slice(0, 2)).toEqual([400, 100]);

    // Custom folder Pv still preserves its own pinned order [300, 100] even after 100 got newer message!
    expect(storage.getFolderDialogs(12).map((d) => d.peerId).slice(0, 2)).toEqual([300, 100]);

    // Missing dialog toggle does not throw
    expect(() => storage.handleDialogTogglePinned(undefined, true, FOLDER_ID_ALL, 9999)).not.toThrow();
    expect(storage.getPinnedOrders(FOLDER_ID_ALL)[0]).toBe(9999);
  });

  it('preserves exact pinned order across localCacheDb cold-start hydration including custom folder index changes', async() => {
    const db = new LocalCacheDb({accountNumber: 1, dbName: `pinned-cold-${Date.now()}-${++dbSeq}`});
    const order = [-4410093454, -956680470, 91118049, 6566736341];
    const dialogs = order.map((peerId, pos) => ({
      _: 'dialog',
      peerId,
      folder_id: FOLDER_ID_ALL,
      pFlags: {pinned: true},
      index_0: getPinnedIndexByPosition(pos),
      index_3: getPinnedIndexByPosition(order.length - 1 - pos),
      unread_count: 0
    }));
    dialogs.push({
      _: 'dialog',
      peerId: 888,
      folder_id: FOLDER_ID_ALL,
      pFlags: {},
      index_0: 1700099999 * 0x10000,
      index_3: 1700099999 * 0x10000,
      unread_count: 2
    });

    await persistDialogSnapshot({accountNumber: 1, db, immediate: true, dialogs});

    // Update custom folder pin order (index_3) WITHOUT changing index_0 — must NOT be deduped!
    const updatedCustomOrder = dialogs.map((d) => {
      if(d.peerId === -4410093454) return {...d, index_3: getPinnedIndexByPosition(0)};
      if(d.peerId === 6566736341) return {...d, index_3: getPinnedIndexByPosition(3)};
      return d;
    });
    const flushed = await persistDialogSnapshot({accountNumber: 1, db, immediate: true, dialogs: updatedCustomOrder});
    expect(flushed.flushed).toBe(true);
    expect(flushed.dialogs).toBe(2);

    const peersStore = createPeersStore();
    const dialogsStore = createDialogsStore();
    const hydrated = await hydrateColdStart({accountNumber: 1, peersStore, dialogsStore, db});
    expect(hydrated.dialogsCount).toBe(5);

    expect(dialogsStore.getFolderDialogs(FOLDER_ID_ALL).map((d) => d.peerId)).toEqual([
      ...order,
      888
    ]);
    expect(dialogsStore.getFolderDialogs(12, undefined, 'index_3').map((d) => d.peerId)).toEqual([
      -4410093454,
      91118049,
      -956680470,
      6566736341,
      888
    ]);

    await db.close();
  });

  it('SortedDialogList and AutonomousDialogListBase render and reconcile exact pinned order even when mirror is stale', async() => {
    const scrollableContainer = document.createElement('div');
    Object.defineProperty(scrollableContainer, 'clientHeight', {value: 600, configurable: true});

    const elements = new Map();
    const appDialogsManager = {
      addListDialog: vi.fn(({peerId}) => {
        const listEl = document.createElement('a');
        listEl.dataset.peerId = String(peerId);
        const dialogElement = {
          dom: {listEl, lastMessageSpan: document.createElement('span')},
          destroy: vi.fn()
        };
        elements.set(peerId, dialogElement);
        return dialogElement;
      }),
      setLastMessageN: vi.fn()
    };

    const previousProxy = getTelegramProxy();
    const mirrorHub = createMirrorHub();
    setTelegramProxy({
      mirrorHub,
      mirrors: mirrorHub.mirrors,
      subscribeMirror: (name, listener) => mirrorHub.subscribe(name, listener),
      getDialog: (peerId) => mirrorHub.mirrors.dialogs[peerId],
      getForumTopic: (peerId, id) => mirrorHub.mirrors.dialogLists.topics[`${peerId}_${id}`]
    });

    try {
      // Seed stale cold-start order in @stores/dialogs mirror
      const peerIds = [91118049, 6566736341, -4410093454, -956680470];
    reconcileDialogs({
      91118049: {_: 'dialog', peerId: 91118049, folder_id: 0, pFlags: {pinned: true}, index_0: getPinnedIndexByPosition(0)},
      6566736341: {_: 'dialog', peerId: 6566736341, folder_id: 0, pFlags: {pinned: true}, index_0: getPinnedIndexByPosition(1)},
      '-4410093454': {_: 'dialog', peerId: -4410093454, folder_id: 0, pFlags: {pinned: true}, index_0: getPinnedIndexByPosition(2)},
      '-956680470': {_: 'dialog', peerId: -956680470, folder_id: 0, pFlags: {pinned: true}, index_0: getPinnedIndexByPosition(3)}
    });

    const sortedList = new SortedDialogList({
      appDialogsManager,
      managers: {dialogsStorage: {getDialogIndex: vi.fn()}},
      scrollable: {container: scrollableContainer},
      indexKey: 'index_0',
      itemSize: 72
    });

    for(const peerId of peerIds) {
      await sortedList.add(peerId);
    }
    expect(sortedList.getSortedItems().map((item) => item.id)).toEqual([91118049, 6566736341, -4410093454, -956680470]);

    // Authoritative server order arrives while mirror still holds stale indices
    const authoritativeOrder = [-4410093454, -956680470, 91118049, 6566736341];
    const freshDialogs = authoritativeOrder.map((peerId, pos) => ({
      _: 'dialog',
      peerId,
      folder_id: 0,
      pFlags: {pinned: true},
      index_0: getPinnedIndexByPosition(pos)
    }));

    const baseList = Object.create(AutonomousDialogListBase.prototype);
    baseList.sortedList = sortedList;
    baseList.indexKey = 'index_0';
    baseList.appDialogsManager = appDialogsManager;
    baseList.getDialogKey = (dialog) => dialog.peerId;
    baseList.getDialogElement = (key) => sortedList.getDialogElement(key);
    baseList.canUpdateDialog = () => true;

    baseList.reconcileFetchedDialogs(freshDialogs, freshDialogs.length);

    expect(sortedList.getSortedItems().map((item) => item.id)).toEqual(authoritativeOrder);
    // Verify DOM top coordinates strictly match top-to-bottom pinned order
    const domOrder = authoritativeOrder.map((peerId) => parseInt(elements.get(peerId).dom.listEl.style.top, 10));
    expect(domOrder).toEqual([0, 72, 144, 216]);

    // Direct update(key, undefined, dialog) also uses fresh dialog index over stale mirror
    await sortedList.update(6566736341, undefined, {
      _: 'dialog',
      peerId: 6566736341,
      folder_id: 0,
      pFlags: {pinned: true},
      index_0: getPinnedIndexByPosition(0) + 0x10000
    });
    expect(sortedList.getSortedItems()[0].id).toBe(6566736341);

    sortedList.destroy();
    } finally {
      setTelegramProxy(previousProxy);
    }
  });
});
