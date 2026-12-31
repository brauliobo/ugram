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
  if(typeof window !== 'undefined' && !window.matchMedia) {
    window.matchMedia = () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    });
  }
});

vi.mock('@components/sidebarRight', () => ({
  RIGHT_COLUMN_ACTIVE_CLASSNAME: 'is-right-column-shown',
  default: {
    getTab: () => undefined,
    replaceSharedMediaTab: vi.fn(),
    sidebarEl: document.createElement('div')
  }
}));

import '@helpers/peerIdPolyfill';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import {ApiManagerProxy} from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import {reconcileDialogList} from '@stores/dialogs';
import {peerSettingsStore, scheduledMessagesStore} from '@stores/chatQueries';
import {fullPeersStore} from '@stores/fullPeers';
import {decorateUgramHistoryBadge, invalidateUgramHistorySummaryCache} from '@components/chat/ugramHistory';
import AppUgramManager from '@/ugram/appManagers/appUgramManager';
import Chat from '@components/chat/chat';
import ChatTopbar from '@components/chat/topbar';
import ChatInput from '@components/chat/input';
import {ChatType} from '@components/chat/chatType';
import {RIGHT_COLUMN_ACTIVE_CLASSNAME} from '@components/sidebarRight';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {mockBackend} from '@/tests/helpers/mockBackend';

function flushMicrotasks() {
  return Promise.resolve().then(() => Promise.resolve()).then(() => Promise.resolve()).then(() => Promise.resolve());
}

function createMemoryVault() {
  const store = new Map();
  return {
    async get(id) {
      return store.get(id);
    },
    async getAll() {
      return Object.fromEntries(store.entries());
    },
    async set(id, value) {
      store.set(id, value);
    },
    async delete(id) {
      store.delete(id);
    },
    async clear() {
      store.clear();
    }
  };
}

function createProxyHarness(mirrors = {}) {
  const proxy = Object.create(ApiManagerProxy.prototype);
  proxy.mirrors = {
    state: {},
    peers: {},
    dialogs: {},
    ...mirrors
  };
  proxy.folderUnreadCountCache = new Map();
  proxy.folderUnreadCacheGeneration = 0;
  proxy.pendingFolderUnreadBatches = new Map();
  proxy.inFlightFolderUnread = new Map();
  proxy.peerLocalMutedCache = new Map();
  proxy.pendingPeerLocalMuted = new Map();
  proxy.peerLocalMutedCacheGeneration = 0;
  proxy.forumTopicCache = new Map();
  proxy.pendingForumTopics = new Map();
  proxy.forumTopicCacheGeneration = 0;
  proxy.customEmojiDocCache = new Map();
  return proxy;
}

describe('Chat native open & RPC storm elimination', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    invalidateUgramHistorySummaryCache();
    document.body.classList.remove(RIGHT_COLUMN_ACTIVE_CLASSNAME);
  });

  describe('1. ugramHistory batch summary map coalescing & invalidation', () => {
    it('coalesces 40 bubble badge decorations into 1 getPeerHistorySummaryMap RPC, hits cache on repeat, and invalidates cleanly', async() => {
      let resolveBatch;
      const getPeerHistorySummaryMap = vi.fn(() => new Promise((resolve) => {
        resolveBatch = resolve;
      }));
      const getMessageHistorySummary = vi.fn();
      const managers = ((__m) => { mockBackend({history: {...__m.appUgramManager}}); return __m; })({
        appUgramManager: {
          getPeerHistorySummaryMap,
          getMessageHistorySummary
        }
      });

      const peerId = 55001;
      const bubbles = [];
      for(let mid = 1; mid <= 40; ++mid) {
        const bubble = document.createElement('div');
        const timeSpan = document.createElement('span');
        bubbles.push({bubble, timeSpan, mid});
        decorateUgramHistoryBadge({
          managers,
          bubble,
          timeSpan,
          message: {peerId, mid},
          middleware: () => true
        });
      }

      // 40 concurrent decorations -> 1 single batched peer summary RPC
      expect(getPeerHistorySummaryMap).toHaveBeenCalledTimes(1);
      expect(getPeerHistorySummaryMap).toHaveBeenCalledWith(peerId);
      expect(getMessageHistorySummary).not.toHaveBeenCalled();

      resolveBatch({
        '5': {edits: 2, deletions: 0},
        '17': {edits: 0, deletions: 1}
      });
      await flushMicrotasks();

      expect(bubbles[4].bubble.classList.contains('has-ugram-history')).toBe(true);
      expect(bubbles[16].bubble.classList.contains('is-ugram-deleted')).toBe(true);
      expect(bubbles[0].bubble.classList.contains('has-ugram-history')).toBe(false);

      // Repeat decoration on cached peer -> 0 additional RPCs (applied synchronously!)
      const extraBubble = document.createElement('div');
      const extraTime = document.createElement('span');
      decorateUgramHistoryBadge({
        managers,
        bubble: extraBubble,
        timeSpan: extraTime,
        message: {peerId, mid: 17},
        middleware: () => true
      });
      expect(getPeerHistorySummaryMap).toHaveBeenCalledTimes(1);
      expect(extraBubble.classList.contains('is-ugram-deleted')).toBe(true);

      // Invalidation via event (history_delete / ugram_history_cleared) refetches once
      getPeerHistorySummaryMap.mockResolvedValueOnce({
        '17': {edits: 0, deletions: 1},
        '25': {edits: 1, deletions: 0}
      });
      rootScope.dispatchEventSingle('history_delete', {peerId});
      const afterBubble = document.createElement('div');
      const afterTime = document.createElement('span');
      decorateUgramHistoryBadge({
        managers,
        bubble: afterBubble,
        timeSpan: afterTime,
        message: {peerId, mid: 25},
        middleware: () => true
      });
      await flushMicrotasks();

      expect(getPeerHistorySummaryMap).toHaveBeenCalledTimes(2);
      expect(afterBubble.classList.contains('has-ugram-history')).toBe(true);

      // Global clear invalidates cache
      getPeerHistorySummaryMap.mockResolvedValueOnce({});
      rootScope.dispatchEventSingle('ugram_history_cleared');
      decorateUgramHistoryBadge({
        managers,
        bubble: document.createElement('div'),
        timeSpan: document.createElement('span'),
        message: {peerId, mid: 25},
        middleware: () => true
      });
      expect(getPeerHistorySummaryMap).toHaveBeenCalledTimes(3);
    });

    it('builds per-peer summary map in AppUgramManager and returns {} for peers without records', async() => {
      const manager = new AppUgramManager();
      manager.vault = createMemoryVault();
      manager.setSettings({
        history: {
          keepDeletedMessages: true,
          keepEditHistory: true,
          retentionDays: 0
        }
      });

      expect(await manager.getPeerHistorySummaryMap(999)).toEqual({});

      await manager.recordMessageEdit(100, 10, {_: 'message', id: 10, message: 'v1'}, {_: 'message', id: 10, message: 'v2'});
      await manager.recordMessageEdit(100, 10, {_: 'message', id: 10, message: 'v2'}, {_: 'message', id: 10, message: 'v3'});
      await manager.recordMessageDeletions(100, [{mid: 11, message: {_: 'message', id: 11, message: 'bye'}}]);
      await manager.recordMessageEdit(200, 5, {_: 'message', id: 5, message: 'a'}, {_: 'message', id: 5, message: 'b'});

      expect(await manager.getPeerHistorySummaryMap(100)).toEqual({
        '10': {edits: 2, deletions: 0},
        '11': {edits: 0, deletions: 1}
      });
      expect(await manager.getPeerHistorySummaryMap(200)).toEqual({
        '5': {edits: 1, deletions: 0}
      });
      expect(await manager.getPeerHistorySummaryMap(300)).toEqual({});

      await manager.clearRecords();
      expect(await manager.getPeerHistorySummaryMap(100)).toEqual({});
    });
  });

  describe('2. ApiManagerProxy RPC deduplication, caching, and sync peer flag short-circuits', () => {
    it('deduplicates & caches isPeerLocalMuted across bursts and invalidates on notify changes', async() => {
      let resolveMuted;
      const superInvokeSpy = vi.spyOn(MTProtoMessagePort.prototype, 'invoke').mockImplementation(
        () => new Promise((resolve) => {
          resolveMuted = resolve;
        })
      );

      const accountNumber = getCurrentAccount();
      const proxy = createProxyHarness();

      // 50 simultaneous calls for same peer -> 1 single worker RPC
      const promises = Array.from({length: 50}, () =>
        proxy.invoke('manager', {
          name: 'appNotificationsManager',
          method: 'isPeerLocalMuted',
          args: [{peerId: -1001, respectType: true}],
          accountNumber
        }, false)
      );
      expect(superInvokeSpy).toHaveBeenCalledTimes(1);

      resolveMuted(true);
      const results = await Promise.all(promises);
      expect(results.every((value) => value === true)).toBe(true);

      // Subsequent reads hit cache with 0 worker RPCs
      const cached = await proxy.invoke('manager', {
        name: 'appNotificationsManager',
        method: 'isPeerLocalMuted',
        args: [{peerId: -1001, respectType: true}],
        accountNumber
      }, false);
      expect(cached).toBe(true);
      expect(superInvokeSpy).toHaveBeenCalledTimes(1);

      // Invalidation for that peer triggers a fresh worker call
      superInvokeSpy.mockResolvedValueOnce(false);
      proxy.invalidatePeerLocalMutedCache(accountNumber, -1001);
      const refreshed = await proxy.invoke('manager', {
        name: 'appNotificationsManager',
        method: 'isPeerLocalMuted',
        args: [{peerId: -1001, respectType: true}],
        accountNumber
      }, false);
      expect(refreshed).toBe(false);
      expect(superInvokeSpy).toHaveBeenCalledTimes(2);
    });

    it('primes getFolderUnreadCount directly from folder_unread payload with 0 worker RPCs and deduplicates in-flight calls', async() => {
      let resolveFirst;
      const superInvokeSpy = vi.spyOn(MTProtoMessagePort.prototype, 'invoke').mockImplementation(
        () => new Promise((resolve) => {
          resolveFirst = resolve;
        })
      );
      const accountNumber = getCurrentAccount();
      const proxy = createProxyHarness();

      // Priming from folder_unread event payload serves getFolderUnreadCount(filterId) with 0 RPCs
      proxy.primeFolderUnreadCountCache(accountNumber, {
        id: 2,
        unreadPeerIds: new Set([1, 2, 3]),
        unreadUnmutedPeerIds: new Set([1]),
        unreadMentionsPeerIds: new Set([2])
      });

      const primed = await proxy.invoke('manager', {
        name: 'dialogsStorage',
        method: 'getFolderUnreadCount',
        args: [2],
        accountNumber
      }, false);
      expect(primed).toEqual({
        unreadUnmutedCount: 1,
        unreadCount: 3,
        unreadMentionsCount: 1
      });
      expect(superInvokeSpy).not.toHaveBeenCalled();

      // In-flight deduplication across separate microtask ticks for unprimed folder 7
      const p1 = proxy.invoke('manager', {
        name: 'dialogsStorage',
        method: 'getFolderUnreadCount',
        args: [7],
        accountNumber
      }, false);
      await Promise.resolve(); // flushes batch #1 to worker (still in-flight!)
      const p2 = proxy.invoke('manager', {
        name: 'dialogsStorage',
        method: 'getFolderUnreadCount',
        args: [7],
        accountNumber
      }, false);
      expect(superInvokeSpy).toHaveBeenCalledTimes(1);

      resolveFirst({unreadUnmutedCount: 4, unreadCount: 6, unreadMentionsCount: 0});
      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1).toEqual({unreadUnmutedCount: 4, unreadCount: 6, unreadMentionsCount: 0});
      expect(r2).toEqual(r1);
    });

    it('resolves mirrored forum topics with 0 RPCs and deduplicates/caches non-mirrored getForumTopic calls', async() => {
      const superInvokeSpy = vi.spyOn(MTProtoMessagePort.prototype, 'invoke').mockResolvedValue({
        _: 'forumTopic',
        id: 77,
        peerId: -500,
        title: 'Fallback'
      });
      const accountNumber = getCurrentAccount();
      const proxy = createProxyHarness();

      // 1. Mirrored topic in @stores/dialogs -> 0 RPCs
      const mirroredTopic = {_: 'forumTopic', id: 42, peerId: -500, title: 'General'};
      reconcileDialogList('topics', '-500_42', mirroredTopic);
      const fromMirror = await proxy.invoke('manager', {
        name: 'dialogsStorage',
        method: 'getForumTopic',
        args: [-500, 42],
        accountNumber
      }, false);
      expect(fromMirror).toEqual(mirroredTopic);
      expect(superInvokeSpy).not.toHaveBeenCalled();

      // 2. Non-mirrored topic -> 30 concurrent calls collapse to 1 RPC, then cached
      const results = await Promise.all(
        Array.from({length: 30}, () =>
          proxy.invoke('manager', {
            name: 'dialogsStorage',
            method: 'getForumTopic',
            args: [-500, 77],
            accountNumber
          }, false)
        )
      );
      expect(superInvokeSpy).toHaveBeenCalledTimes(1);
      expect(results[0].title).toBe('Fallback');

      const cachedHit = await proxy.invoke('manager', {
        name: 'dialogsStorage',
        method: 'getForumTopic',
        args: [-500, 77],
        accountNumber
      }, false);
      expect(cachedHit.title).toBe('Fallback');
      expect(superInvokeSpy).toHaveBeenCalledTimes(1);

      // Cleanup mirrored entry
      reconcileDialogList('topics', '-500_42', undefined);
    });

    it('short-circuits cached peer flags, stars, anonymous sending, dialog index, and pinned orders with 0 worker RPCs', async() => {
      const superInvokeSpy = vi.spyOn(MTProtoMessagePort.prototype, 'invoke').mockResolvedValue('worker-fallback');
      const accountNumber = getCurrentAccount();
      const broadcastPeerId = (-100).toPeerId(true);
      const forumPeerId = (-200).toPeerId(true);
      const botforumPeerId = (300).toPeerId(false);
      const monoforumPeerId = (-400).toPeerId(true);

      const proxy = createProxyHarness({
        state: {
          pinnedOrders: {
            0: [-100, -200]
          }
        },
        peers: {
          [broadcastPeerId]: {
            _: 'channel',
            id: 100,
            pFlags: {broadcast: true},
            send_paid_messages_stars: 50
          },
          [forumPeerId]: {
            _: 'channel',
            id: 200,
            pFlags: {megagroup: true, forum: true, gigagroup: true},
            admin_rights: {_: 'chatAdminRights', pFlags: {anonymous: true, manage_topics: true, manage_direct_messages: true}}
          },
          [botforumPeerId]: {
            _: 'user',
            id: 300,
            pFlags: {bot: true, bot_forum_view: true, bot_forum_can_manage_topics: true}
          },
          [monoforumPeerId]: {
            _: 'channel',
            id: 400,
            pFlags: {monoforum: true},
            linked_monoforum_id: 200
          }
        },
        dialogs: {
          [broadcastPeerId]: {
            _: 'dialog',
            peerId: broadcastPeerId,
            index_0: 987654
          }
        }
      });

      // Sync helpers directly on proxy
      expect(proxy.isBroadcast(broadcastPeerId)).toBe(true);
      expect(proxy.isBroadcast(forumPeerId)).toBe(false);
      expect(proxy.isForum(forumPeerId)).toBe(true);
      expect(proxy.isBroadcastGroup(forumPeerId)).toBe(true);
      expect(proxy.isBotforum(botforumPeerId)).toBe(true);
      expect(proxy.isMonoforum(monoforumPeerId)).toBe(true);

      // Manager RPC short-circuits -> 0 worker calls
      expect(await proxy.invoke('manager', {name: 'appPeersManager', method: 'isBroadcast', args: [broadcastPeerId], accountNumber}, false)).toBe(true);
      expect(await proxy.invoke('manager', {name: 'appPeersManager', method: 'isForum', args: [forumPeerId], accountNumber}, false)).toBe(true);
      expect(await proxy.invoke('manager', {name: 'appPeersManager', method: 'isBroadcastGroup', args: [forumPeerId], accountNumber}, false)).toBe(true);
      expect(await proxy.invoke('manager', {name: 'appPeersManager', method: 'isBotforum', args: [botforumPeerId], accountNumber}, false)).toBe(true);
      expect(await proxy.invoke('manager', {name: 'appPeersManager', method: 'isMonoforum', args: [monoforumPeerId], accountNumber}, false)).toBe(true);
      expect(await proxy.invoke('manager', {name: 'appPeersManager', method: 'canManageDirectMessages', args: [monoforumPeerId], accountNumber}, false)).toBe(true);
      expect(await proxy.invoke('manager', {name: 'appMessagesManager', method: 'isAnonymousSending', args: [forumPeerId], accountNumber}, false)).toBe(true);
      expect(await proxy.invoke('manager', {name: 'appMessagesManager', method: 'isAnonymousSending', args: [botforumPeerId], accountNumber}, false)).toBe(false);
      expect(await proxy.invoke('manager', {name: 'appChatsManager', method: 'getStarsAmount', args: [100], accountNumber}, false)).toBe(50);
      expect(await proxy.invoke('manager', {name: 'dialogsStorage', method: 'getDialogIndex', args: [broadcastPeerId, 'index_0'], accountNumber}, false)).toBe(987654);
      expect(await proxy.invoke('manager', {name: 'dialogsStorage', method: 'getPinnedOrders', args: [0], accountNumber}, false)).toEqual([-100, -200]);
      expect(await proxy.invoke('manager', {name: 'dialogsStorage', method: 'canManageTopic', args: [{peerId: forumPeerId, pFlags: {}}], accountNumber}, false)).toBe(true);

      expect(superInvokeSpy).not.toHaveBeenCalled();

      // Uncached peer falls through cleanly to worker
      const uncached = await proxy.invoke('manager', {
        name: 'appPeersManager',
        method: 'isForum',
        args: [(-99999).toPeerId(true)],
        accountNumber
      }, false);
      expect(uncached).toBe('worker-fallback');
      expect(superInvokeSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('3. Deferred non-critical metadata fetches on chat open (chat / topbar / input)', () => {
    it('Chat.finishPeerChange defers right-sidebar profile/search hydration until after initial open or sidebar toggle', () => {
      vi.useFakeTimers();
      const fillProfileElements = vi.fn(() => Promise.resolve());
      const loadSidebarMedia = vi.fn();
      const sharedMediaTab = {fillProfileElements, loadSidebarMedia, destroy: vi.fn()};

      const fakeChat = Object.create(Chat.prototype);
      fakeChat.peerId = 12345;
      fakeChat.type = ChatType.Chat;
      fakeChat.peerChanged = false;
      fakeChat.isMainChat = false;
      fakeChat.sharedMediaTab = sharedMediaTab;
      fakeChat.sharedMediaTabs = [sharedMediaTab];
      fakeChat.container = document.createElement('div');
      fakeChat.log = {setPrefix: vi.fn()};
      fakeChat.cleanup = vi.fn();
      fakeChat.handleBackgrounds = vi.fn(() => undefined);
      fakeChat.topbar = {finishPeerChange: vi.fn(() => undefined)};
      fakeChat.bubbles = {finishPeerChange: vi.fn(() => undefined)};
      fakeChat.input = {finishPeerChange: vi.fn(() => undefined)};

      let alive = true;
      const middleware = () => alive;
      Chat.prototype.finishPeerChange.call(fakeChat, {middleware});

      // Immediately after finishPeerChange (t = 0ms): zero heavy sidebar RPCs fired!
      expect(fillProfileElements).not.toHaveBeenCalled();
      expect(loadSidebarMedia).not.toHaveBeenCalled();

      // Opening the right sidebar immediately triggers hydration once
      rootScope.dispatchEventSingle('right_sidebar_toggle', true);
      expect(fillProfileElements).toHaveBeenCalledTimes(1);
      expect(loadSidebarMedia).toHaveBeenCalledTimes(1);

      // Timer expiring later does not double-hydrate
      vi.advanceTimersByTime(500);
      expect(fillProfileElements).toHaveBeenCalledTimes(1);
      expect(loadSidebarMedia).toHaveBeenCalledTimes(1);

      // Switching away before defer fires cancels hydration completely
      const fillProfileElements2 = vi.fn(() => Promise.resolve());
      const loadSidebarMedia2 = vi.fn();
      const tab2 = {fillProfileElements: fillProfileElements2, loadSidebarMedia: loadSidebarMedia2, destroy: vi.fn()};
      fakeChat.peerChanged = false;
      fakeChat.sharedMediaTab = tab2;
      fakeChat.sharedMediaTabs = [tab2];
      alive = true;
      Chat.prototype.finishPeerChange.call(fakeChat, {middleware});
      alive = false;
      vi.advanceTimersByTime(500);
      expect(fillProfileElements2).not.toHaveBeenCalled();
      expect(loadSidebarMedia2).not.toHaveBeenCalled();
    });

    it('ChatTopbar.finishPeerChange defers secondary plates (getPeerSettings / getProfileByPeerId) past the initial 80ms window', () => {
      vi.useFakeTimers();
      const prevManagers = rootScope.managers;
      const getProfileByPeerId = vi.fn(() => Promise.resolve({_: 'userFull', id: 777}));
      const getPeerSettings = vi.fn(() => Promise.resolve({_: 'peerSettings', pFlags: {}}));
      const getGlobalPrivacySettings = vi.fn(() => Promise.resolve({_: 'globalPrivacySettings', pFlags: {}}));
      const getScheduledMessages = vi.fn(() => Promise.resolve([]));
      rootScope.managers = ((__m) => { mockBackend({profile: {...__m.appProfileManager}, privacy: {...__m.appPrivacyManager}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
        appProfileManager: {getProfileByPeerId, getPeerSettings},
        appPrivacyManager: {getGlobalPrivacySettings},
        appMessagesManager: {getScheduledMessages}
      });
      const requestsSetPeerId = vi.fn(() => ({cached: false, result: Promise.resolve(() => {})}));
      const actionsSetPeerId = vi.fn(() => ({cached: false, result: Promise.resolve(() => {})}));
      const removeFeeSetPeerId = vi.fn(() => ({cached: false, result: Promise.resolve(() => {})}));
      const fullPeerSpy = vi.spyOn(fullPeersStore, 'getAccessor');
      const peerSettingsSpy = vi.spyOn(peerSettingsStore, 'getAccessor');
      const scheduledSpy = vi.spyOn(scheduledMessagesStore, 'getAccessor');

      try {
        const fakeTopbar = Object.create(ChatTopbar.prototype);
        fakeTopbar.peerChangeGeneration = 0;
        fakeTopbar.buttonVerificationGuard = {invalidate: vi.fn()};
        fakeTopbar.chat = {
          peerId: 777,
          threadId: undefined,
          monoforumThreadId: undefined,
          type: ChatType.Chat
        };
        fakeTopbar.container = document.createElement('div');
        fakeTopbar.person = document.createElement('div');
        fakeTopbar.title = document.createElement('div');
        fakeTopbar.subtitle = document.createElement('div');
        const avatarNode = document.createElement('div');
        avatarNode.dataset.peerId = '777';
        fakeTopbar.avatar = {
          node: avatarNode,
          setAutoDeletePeriod: vi.fn()
        };
        fakeTopbar.verifyButtons = vi.fn();
        fakeTopbar.revealPreparedPinnedMessage = vi.fn();
        fakeTopbar.createStatus = vi.fn(() => ({prepare: vi.fn(() => Promise.resolve(() => {})), destroy: vi.fn()}));
        fakeTopbar.setTitleManual = vi.fn(() => Promise.resolve(() => {}));
        fakeTopbar.setupPinnedMessageForPeer = vi.fn();
        fakeTopbar.plates = {
          live: {setPeerId: vi.fn()},
          groupCall: {setPeerId: vi.fn()},
          translation: {setPeerId: vi.fn()},
          sponsored: {setPeerId: vi.fn()},
          requests: {setPeerId: requestsSetPeerId, unset: vi.fn()},
          actions: {setPeerId: actionsSetPeerId, unset: vi.fn()},
          removeFee: {setPeerId: removeFeeSetPeerId, hide: vi.fn()}
        };

        const alive = true;
        const apply = ChatTopbar.prototype.finishPeerChange.call(fakeTopbar, {middleware: () => alive});
        apply();

        // At t = 0ms: topbar painted synchronously, zero secondary metadata fetches fired yet!
        expect(requestsSetPeerId).not.toHaveBeenCalled();
        expect(actionsSetPeerId).not.toHaveBeenCalled();
        expect(removeFeeSetPeerId).not.toHaveBeenCalled();
        expect(getProfileByPeerId).not.toHaveBeenCalled();
        expect(getPeerSettings).not.toHaveBeenCalled();
        expect(getScheduledMessages).not.toHaveBeenCalled();
        expect(fullPeerSpy).not.toHaveBeenCalled();
        expect(peerSettingsSpy).not.toHaveBeenCalled();
        expect(scheduledSpy).not.toHaveBeenCalled();

        // After 80ms defer: secondary plates & chrome subscribe (still without scheduledMids!)
        vi.advanceTimersByTime(85);
        expect(requestsSetPeerId).toHaveBeenCalledWith(777);
        expect(actionsSetPeerId).toHaveBeenCalledWith(777);
        expect(removeFeeSetPeerId).toHaveBeenCalledWith(777);
        expect(getProfileByPeerId).toHaveBeenCalledWith(777, false);
        expect(getPeerSettings).toHaveBeenCalledWith(777);
        expect(getScheduledMessages).not.toHaveBeenCalled();
        expect(scheduledSpy).not.toHaveBeenCalled();

        // Cleanup on destroy
        fakeTopbar.unbindChatChrome?.();
        clearTimeout(fakeTopbar.deferredMetadataTimer);
      } finally {
        rootScope.managers = prevManagers;
      }
    });

    it('ChatInput.finishPeerChange defers scheduledMessages / fullPeer subscription past the initial 80ms window', () => {
      vi.useFakeTimers();
      const fullPeerSpy = vi.spyOn(fullPeersStore, 'getAccessor');
      const scheduledSpy = vi.spyOn(scheduledMessagesStore, 'getAccessor');
      const peerSettingsSpy = vi.spyOn(peerSettingsStore, 'getAccessor');

      const fakeInput = Object.create(ChatInput.prototype);
      fakeInput.chat = {
        peerId: 888,
        threadId: undefined,
        monoforumThreadId: undefined,
        type: ChatType.Chat,
        noInput: false,
        isForum: false,
        isForumTopic: false,
        isBotforum: false,
        isMonoforum: false,
        canManageDirectMessages: false,
        canManageBotforumTopics: false,
        isPremiumRequired: false,
        isTemporaryThread: false,
        starsAmount: undefined,
        appConfig: {},
        canManageAutoDelete: vi.fn(() => Promise.resolve(true))
      };
      fakeInput.chatInput = document.createElement('div');
      fakeInput.botStartBtn = document.createElement('button');
      fakeInput.unblockBtn = document.createElement('button');
      fakeInput.btnSuggestPost = document.createElement('button');
      fakeInput.btnAutoDeletePeriod = document.createElement('button');
      fakeInput.createSendAs = vi.fn(() => undefined);
      fakeInput.filterAttachMenuButtons = vi.fn(() => undefined);
      fakeInput.canShowSuggestPostButton = vi.fn(() => false);
      fakeInput._center = vi.fn();
      fakeInput.setStarsAmount = vi.fn();
      fakeInput.inputState = {set: vi.fn()};
      fakeInput.getNeededFakeContainer = vi.fn(() => Promise.resolve(undefined));
      fakeInput.getPlaceholderParams = vi.fn(() => Promise.resolve({key: 'Message'}));

      let alive = true;
      const apply = ChatInput.prototype.finishPeerChange.call(fakeInput, {
        peerId: 888,
        middleware: () => alive
      });
      apply();

      // At t = 0ms: input applied synchronously without firing scheduledMessages or fullPeer fetches!
      expect(fullPeerSpy).not.toHaveBeenCalled();
      expect(scheduledSpy).not.toHaveBeenCalled();
      expect(peerSettingsSpy).not.toHaveBeenCalled();

      // Switching away before 80ms prevents any deferred subscription from firing
      alive = false;
      vi.advanceTimersByTime(100);
      expect(fullPeerSpy).not.toHaveBeenCalled();
      expect(scheduledSpy).not.toHaveBeenCalled();
      expect(peerSettingsSpy).not.toHaveBeenCalled();
    });
  });
});
