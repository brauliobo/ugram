import {describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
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

vi.mock('@components/sidebarLeft', () => ({
  LEFT_COLUMN_ACTIVE_CLASSNAME: 'is-left-column-shown',
  default: {
    isCollapsed: () => false,
    sidebarEl: document.createElement('div')
  }
}));

vi.mock('@components/sidebarRight', () => ({
  RIGHT_COLUMN_ACTIVE_CLASSNAME: 'is-right-column-shown',
  default: {
    getTab: () => undefined,
    replaceSharedMediaTab: vi.fn(),
    sidebarEl: document.createElement('div')
  }
}));

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getChat: () => undefined,
    getUser: () => undefined,
    getPeer: () => undefined,
    getMessageByPeer: () => undefined,
    isForum: () => false,
    isBotforum: () => false,
    updateTabState: () => {},
    getAppConfig: () => Promise.resolve({})
  }
}));

import {createPeersStore} from '@stores/peers';
import {createDialogsStore} from '@stores/dialogs';
import {createCoalescedCallback} from '@components/chat/chatChrome';
import {diffNewHistoryIds, haveSameHistoryHead, paintHistoryResult} from '@components/chat/requestHistoryPaint';
import LruCache from '@helpers/lruCache';
import {APP_TABS, AppImManager, MAX_CACHED_CHATS} from '@lib/appImManager';
import {ChatType} from '@components/chat/chatType';
import {mockBackend} from '@/tests/helpers/mockBackend';

const flushMicrotasks = async() => {
  for(let i = 0; i < 4; ++i) await Promise.resolve();
};

describe('Chat switching smoothness regressions', () => {
  describe('peer and dialog snapshot accessors filter unrelated updates', () => {
    it('notifies getPeerAccessor only when the subscribed peerId changes', () => {
      const store = createPeersStore();
      store.reconcilePeer(10, {_: 'user', first_name: 'Alice', id: 10});
      store.reconcilePeer(20, {_: 'user', first_name: 'Bob', id: 20});

      const onPeer10 = vi.fn();
      const unsub = store.getPeerAccessor(10).subscribe(onPeer10);

      // Unrelated peer update must not trigger peer 10 subscriber
      store.reconcilePeer(20, {_: 'user', first_name: 'Robert', id: 20});
      store.reconcilePeers({
        20: {_: 'user', first_name: 'Rob', id: 20},
        30: {_: 'user', first_name: 'Carol', id: 30}
      });
      expect(onPeer10).not.toHaveBeenCalled();

      // Target peer update (in-place reconcile) MUST notify subscriber
      store.reconcilePeer(10, {_: 'user', first_name: 'Alicia', id: 10});
      expect(onPeer10).toHaveBeenCalledTimes(1);
      expect(onPeer10.mock.calls[0][0].first_name).toBe('Alicia');

      // Batch reconcile containing target peer MUST notify subscriber
      store.reconcilePeers({
        10: {_: 'user', first_name: 'Alice2', id: 10},
        20: {_: 'user', first_name: 'Bobby', id: 20}
      });
      expect(onPeer10).toHaveBeenCalledTimes(2);
      unsub();
    });

    it('notifies getDialogAccessor only when the subscribed dialog peerId changes', () => {
      const store = createDialogsStore();
      store.reconcileDialog(101, {_: 'dialog', peerId: 101, unread_count: 0});
      store.reconcileDialog(202, {_: 'dialog', peerId: 202, unread_count: 1});

      const onDialog101 = vi.fn();
      const unsub = store.getDialogAccessor(101).subscribe(onDialog101);

      // Unrelated dialog, folder loaded flag, and topic list updates must not fire
      store.reconcileDialog(202, {_: 'dialog', peerId: 202, unread_count: 5});
      store.reconcileDialogs({303: {_: 'dialog', peerId: 303, unread_count: 2}});
      store.setFolderLoaded(0, true);
      store.reconcileDialogList('topics', '202_1', {id: 1, peerId: 202});
      expect(onDialog101).not.toHaveBeenCalled();

      // Target dialog update MUST notify
      store.reconcileDialog(101, {_: 'dialog', peerId: 101, unread_count: 3});
      expect(onDialog101).toHaveBeenCalledTimes(1);
      expect(onDialog101.mock.calls[0][0].unread_count).toBe(3);
      unsub();
    });
  });

  describe('createCoalescedCallback', () => {
    it('batches multiple same-tick schedules into a single invocation and supports cancel', async() => {
      const fn = vi.fn();
      const schedule = createCoalescedCallback(fn);

      schedule();
      schedule();
      schedule();
      schedule();
      expect(fn).not.toHaveBeenCalled();

      await flushMicrotasks();
      expect(fn).toHaveBeenCalledTimes(1);

      schedule();
      schedule.cancel();
      await flushMicrotasks();
      expect(fn).toHaveBeenCalledTimes(1);
    });
  });

  describe('SWR history revalidation diff', () => {
    it('skips onRevalidated when background revalidation returns the same message IDs', async() => {
      const onRevalidated = vi.fn();
      const painted = paintHistoryResult(
        {history: [100, 99, 98]},
        () => Promise.resolve({history: [100, 99, 98]}),
        onRevalidated
      );

      expect(painted.cached).toBe(true);
      expect(await painted.result).toEqual({history: [100, 99, 98]});
      await flushMicrotasks();
      expect(onRevalidated).not.toHaveBeenCalled();
      expect(haveSameHistoryHead({history: [100, 99]}, {history: [100, 99]})).toBe(true);
    });

    it('passes only unseen message IDs to onRevalidated when new messages arrive', async() => {
      const onRevalidated = vi.fn();
      const painted = paintHistoryResult(
        {history: [100, 99]},
        () => Promise.resolve({history: [102, 101, 100, 99]}),
        onRevalidated
      );

      expect(painted.cached).toBe(true);
      await flushMicrotasks();
      expect(onRevalidated).toHaveBeenCalledTimes(1);
      expect(onRevalidated.mock.calls[0][0].history).toEqual([102, 101]);
      expect(diffNewHistoryIds({history: [100, 99]}, {history: [102, 100]})).toEqual([102]);
    });
  });

  describe('AppImManager bounded warm Chat LRU cache', () => {
    function createImHarness() {
      const manager = Object.create(AppImManager.prototype);
      manager.chats = [];
      manager.chatsContainer = document.createElement('div');
      manager.chatPositions = {};
      manager.tabId = APP_TABS.CHAT;
      manager.prevTab = undefined;
      manager.managers = ((__m) => { mockBackend({files: {...__m.apiFileManager}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}}); return __m; })({
        apiFileManager: {setQueueId: vi.fn()},
        appPeersManager: {getPeerMigratedTo: vi.fn(() => Promise.resolve(undefined))}
      });
      manager.dispatchEvent = vi.fn();
      manager.saveChatPosition = vi.fn();
      manager.selectTab = vi.fn();
      manager.chatsSelectTab = vi.fn((chat) => {
        if(manager.prevTab) manager.prevTab.classList.remove('active');
        chat.container.classList.add('active');
        manager.prevTab = chat.container;
      });
      manager.warmChats = new LruCache({
        maxSize: MAX_CACHED_CHATS,
        onEvict: (_key, warmChat) => manager.destroyWarmChatInstance(warmChat)
      });

      const makeChat = (peerId) => {
        const container = document.createElement('div');
        container.className = 'chat tabs-tab';
        manager.chatsContainer.append(container);
        return {
          peerId,
          type: ChatType.Chat,
          inited: true,
          container,
          sharedMediaTab: {peerId},
          bubbles: {
            lazyLoadQueue: {queueId: peerId},
            scrollable: {onScroll: vi.fn()}
          },
          topbar: {pinnedMessage: {setCorrectIndex: vi.fn()}},
          publishBackground: vi.fn(() => Promise.resolve()),
          setPeer: vi.fn(),
          beforeDestroy: vi.fn(),
          destroy: vi.fn()
        };
      };

      return {manager, makeChat};
    }

    it('restores a parked warm chat instantly without calling chat.setPeer again', () => {
      const {manager, makeChat} = createImHarness();
      const chatA = makeChat(1);
      const chatB = makeChat(2);

      manager.chats.push(chatB);
      manager.chatsSelectTab(chatB, false, true);
      manager.parkWarmChat(chatA);

      expect(manager.warmChats.size).toBe(1);
      manager.activateWarmChat(chatA, chatB, false);

      expect(manager.chats[0]).toBe(chatA);
      expect(chatA.setPeer).not.toHaveBeenCalled();
      expect(chatA.container.classList.contains('active')).toBe(true);
      expect(chatB.container.classList.contains('active')).toBe(false);
      expect(manager.warmChats.has(manager.getWarmChatKey(chatB))).toBe(true);
      expect(chatA.publishBackground).toHaveBeenCalledWith('auto');
      expect(manager.managers.apiFileManager.setQueueId).toHaveBeenCalledWith(1);
    });

    it('caps total live chats (active + warm) at MAX_CACHED_CHATS and destroys evicted warm chats', () => {
      const {manager, makeChat} = createImHarness();
      const active = makeChat(100);
      manager.chats.push(active);

      const parked = [];
      for(let i = 1; i <= MAX_CACHED_CHATS + 1; ++i) {
        const c = makeChat(i);
        parked.push(c);
        manager.parkWarmChat(c);
      }

      expect(manager.chats.length + manager.warmChats.size).toBeLessThanOrEqual(MAX_CACHED_CHATS);
      // Oldest 2 parked chats (peer 1 and peer 2) should have been evicted and destroyed
      expect(parked[0].beforeDestroy).toHaveBeenCalledTimes(1);
      expect(parked[0].destroy).toHaveBeenCalledTimes(1);
      expect(parked[0].container.parentElement).toBeNull();
      expect(parked[1].beforeDestroy).toHaveBeenCalledTimes(1);
      expect(parked[1].destroy).toHaveBeenCalledTimes(1);
    });

    it('evictWarmChat destroys a specific parked chat without affecting the active chat', () => {
      const {manager, makeChat} = createImHarness();
      const active = makeChat(10);
      const parked = makeChat(20);
      manager.chats.push(active);
      manager.parkWarmChat(parked);

      expect(manager.evictWarmChat(parked)).toBe(true);
      expect(parked.beforeDestroy).toHaveBeenCalledTimes(1);
      expect(parked.destroy).toHaveBeenCalledTimes(1);
      expect(manager.chats[0]).toBe(active);
      expect(active.destroy).not.toHaveBeenCalled();
    });
  });
});
