import {afterEach, describe, expect, it, vi} from 'vitest';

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
  default: {
    isCollapsed: () => false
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

import LruCache from '@helpers/lruCache';
import {createSwrStore, DEFAULT_SWR_MAX_ENTRIES} from '@stores/swr';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import {AppDialogsManager, MAX_CACHED_FOLDER_VIEWS} from '@lib/appDialogsManager';
import {AppImManager, MAX_CACHED_CHATS} from '@lib/appImManager';
import SidebarSlider, {MAX_CACHED_SLIDER_TABS, SliderSuperTab} from '@components/slider';
import appNavigationController from '@components/appNavigationController';
import {mockBackend} from '@/tests/helpers/mockBackend';

const flush = async() => {
  for(let i = 0; i < 4; ++i) await Promise.resolve();
};

describe('LruCache', () => {
  it('evicts least-recently-used unpinned entries and refreshes recency on get/touch', () => {
    const evicted = [];
    const pinned = new Set(['a']);
    const cache = new LruCache({
      maxSize: 3,
      isPinned: (key) => pinned.has(key),
      onEvict: (key) => evicted.push(key)
    });

    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    expect(cache.get('b')).toBe(2); // refresh 'b' so 'c' becomes oldest unpinned
    cache.set('d', 4);

    expect(evicted).toEqual(['c']);
    expect(cache.has('a')).toBe(true);
    expect(cache.has('b')).toBe(true);
    expect(cache.has('d')).toBe(true);
    expect(cache.size).toBe(3);

    pinned.delete('a');
    cache.set('e', 5);
    expect(evicted).toEqual(['c', 'a']);
    expect([...cache.keys()]).toEqual(['b', 'd', 'e']);
  });
});

describe('AppDialogsManager folder view LRU', () => {
  function createFolderHarness(maxCached = MAX_CACHED_FOLDER_VIEWS) {
    const foldersContainer = document.createElement('div');
    const manager = Object.create(AppDialogsManager.prototype);
    manager.folders = {container: foldersContainer};
    manager.filtersRendered = {};
    manager.xds = {};
    manager.filterId = FOLDER_ID_ALL;
    manager.pinnedTransitionFolderId = undefined;
    manager.maxCachedFolderViews = maxCached;
    manager.onFiltersLengthChange = vi.fn();
    manager.folderViewCache = new LruCache({
      maxSize: maxCached,
      isPinned: (folderId) => folderId === FOLDER_ID_ALL ||
        folderId === FOLDER_ID_ARCHIVE ||
        folderId === manager.filterId ||
        folderId === manager.pinnedTransitionFolderId,
      onEvict: (folderId) => manager.destroyFolderView(folderId, {replaceWithPlaceholder: true})
    });

    const created = [];
    const destroyed = [];
    manager.l = vi.fn((filter) => {
      const container = document.createElement('div');
      container.dataset.mountedFolder = '' + filter.id;
      const ul = document.createElement('ul');
      const scrollable = {
        container,
        attachBorderListeners: vi.fn(),
        append: (...nodes) => container.append(...nodes)
      };
      const xd = {
        filterId: filter.id,
        scrollable,
        clear: vi.fn(),
        reset: vi.fn(),
        onChatsScroll: vi.fn(() => Promise.resolve()),
        destroy: vi.fn(() => destroyed.push(filter.id))
      };
      manager.xds[filter.id] = xd;
      created.push(filter.id);
      return {ul, xd, scrollable};
    });

    return {created, destroyed, foldersContainer, manager};
  }

  it('lazily mounts folders, pins All Chats + active folder, evicts oldest idle, and recreates on revisit', () => {
    const {created, destroyed, foldersContainer, manager} = createFolderHarness(4);

    // Add All Chats + 10 custom folders (like a user with many folders)
    manager.addFilter({id: FOLDER_ID_ALL, localId: 0});
    for(let i = 1; i <= 10; ++i) {
      manager.addFilter({id: 100 + i, localId: i});
    }

    // Only All Chats is eagerly mounted; all other 10 stay lightweight placeholders
    expect(created).toEqual([FOLDER_ID_ALL]);
    expect(foldersContainer.children).toHaveLength(11);
    expect(foldersContainer.children[1].dataset.folderPlaceholder).toBe('101');

    // Open folders 101, 102, 103 -> 4 total mounted (All Chats + 101, 102, 103)
    for(const id of [101, 102, 103]) {
      manager.setFilterId(id);
      manager.ensureFolderView(id);
    }
    expect(Object.keys(manager.xds).map(Number).sort((a, b) => a - b)).toEqual([0, 101, 102, 103]);
    expect(destroyed).toEqual([]);

    // Revisit 101 so 102 becomes the oldest idle folder
    manager.setFilterId(101);
    manager.ensureFolderView(101);

    // Open 104 -> evicts 102 (oldest idle), keeping All Chats (0) and active (104) pinned
    manager.setFilterId(104);
    manager.ensureFolderView(104);

    expect(destroyed).toEqual([102]);
    expect(manager.xds[102]).toBeUndefined();
    expect(manager.xds[FOLDER_ID_ALL]).toBeDefined();
    expect(manager.xds[104]).toBeDefined();
    expect(Object.keys(manager.xds)).toHaveLength(4);
    // Evicted folder keeps its DOM slot as a lightweight placeholder at index 2
    expect(foldersContainer.children).toHaveLength(11);
    expect(foldersContainer.children[2].dataset.folderPlaceholder).toBe('102');

    // Re-opening evicted folder 102 recreates it cleanly and evicts next oldest idle (103)
    manager.setFilterId(102);
    const recreated = manager.ensureFolderView(102);
    expect(recreated).toBeDefined();
    expect(manager.xds[102]).toBe(recreated);
    expect(foldersContainer.children[2].dataset.mountedFolder).toBe('102');
    expect(destroyed).toEqual([102, 103]);
    expect(Object.keys(manager.xds)).toHaveLength(4);
  });

  it('never evicts All Chats or active folder even under a tight limit of 2', () => {
    const {destroyed, manager} = createFolderHarness(2);
    manager.addFilter({id: FOLDER_ID_ALL, localId: 0});
    manager.addFilter({id: 101, localId: 1});
    manager.addFilter({id: 102, localId: 2});

    manager.setFilterId(101);
    manager.ensureFolderView(101);
    manager.setFilterId(102);
    manager.ensureFolderView(102);

    expect(destroyed).toEqual([101]);
    expect(manager.xds[FOLDER_ID_ALL]).toBeDefined();
    expect(manager.xds[102]).toBeDefined();
  });

  it('exports default MAX_CACHED_FOLDER_VIEWS of 6', () => {
    expect(MAX_CACHED_FOLDER_VIEWS).toBe(6);
  });

  it('does not self-trigger getForumUnreadCount loop in setUnreadMessages for non-forum chats', async() => {
    const getForumUnreadCount = vi.fn(() => Promise.resolve({count: 1, hasUnmuted: true}));
    const manager = Object.create(AppDialogsManager.prototype);
    manager.filterId = FOLDER_ID_ALL;
    manager.xds = {};
    manager.xd = {};
    manager.getLastMessageForDialog = vi.fn(() => ({draftMessage: undefined, lastMessage: undefined}));
    manager.managers = ((__m) => { mockBackend({account: {...__m.appNotificationsManager}, dialogs: {...__m.dialogsStorage}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
      appNotificationsManager: {isPeerLocalMuted: vi.fn(() => Promise.resolve(false))},
      dialogsStorage: {
        isDialogPinned: vi.fn(() => Promise.resolve(false)),
        getForumUnreadCount
      },
      appMessagesManager: {isDialogUnread: vi.fn(() => Promise.resolve(true))}
    });
    const setBadgeState = vi.fn();
    const listEl = document.createElement('a');
    const statusSpan = document.createElement('span');
    const dialogElement = {
      isMainList: true,
      dom: {listEl, statusSpan},
      setBadgeState
    };
    const peerId = Object.assign(Number(-100123456), {isAnyChat: () => true, isUser: () => false});
    const dialog = {_: 'dialog', peerId, unread_count: 5, pFlags: {}};

    await manager.setUnreadMessages({dialog, dialogElement});
    await flush();

    expect(getForumUnreadCount).not.toHaveBeenCalled();
    expect(setBadgeState).toHaveBeenCalledTimes(1);
    expect(setBadgeState.mock.calls[0][0].unreadText).toBe('5');
  });
});

describe('createSwrStore LRU eviction', () => {
  function createStoreHarness(maxEntries = 3) {
    const requests = [];
    const store = createSwrStore({
      clearInterval,
      clearTimeout,
      get(peerId, {fresh}) {
        let resolve;
        const promise = new Promise((done) => resolve = done);
        requests.push({fresh, peerId, resolve});
        return promise;
      },
      key: (peerId) => peerId,
      maxEntries,
      now: Date.now,
      setInterval,
      setTimeout,
      subscribe: () => {},
      ttl: 1_000
    });
    return {requests, store};
  }

  it('exports DEFAULT_SWR_MAX_ENTRIES = 250', () => {
    expect(DEFAULT_SWR_MAX_ENTRIES).toBe(250);
  });

  it('enforces maxEntries and refreshes recency on access', async() => {
    const {requests, store} = createStoreHarness(3);

    for(const id of [1, 2, 3]) {
      const p = store.request(id, false);
      requests.at(-1).resolve({id});
      await p;
    }
    expect(store.getSize()).toBe(3);

    // Touch peer 1 via getCached so peer 2 becomes least recently used
    expect(store.getCached(1)).toEqual({id: 1});

    const p4 = store.request(4, false);
    requests.at(-1).resolve({id: 4});
    await p4;

    expect(store.getSize()).toBe(3);
    expect(store.getCached(2)).toBeUndefined();
    expect(store.getCached(1)).toEqual({id: 1});
    expect(store.getCached(3)).toEqual({id: 3});
    expect(store.getCached(4)).toEqual({id: 4});
  });

  it('never evicts entries with active subscribers and evicts once unsubscribed', async() => {
    const {requests, store} = createStoreHarness(2);

    const acc1 = store.getAccessor(1);
    const unsub1 = acc1.subscribe(vi.fn());
    requests.at(-1).resolve({id: 1});
    await flush();

    const p2 = store.request(2, false);
    requests.at(-1).resolve({id: 2});
    await p2;

    const p3 = store.request(3, false);
    requests.at(-1).resolve({id: 3});
    await p3;

    // Peer 1 is subscribed so peer 2 (oldest unpinned) is evicted instead
    expect(store.getSize()).toBe(2);
    expect(store.getCached(1)).toEqual({id: 1});
    expect(store.getCached(2)).toBeUndefined();
    expect(store.getCached(3)).toEqual({id: 3});

    // Add a second active subscriber (peer 3) and a third subscriber (peer 4) -> all pinned
    const unsub3 = store.getAccessor(3).subscribe(vi.fn());
    const unsub4 = store.getAccessor(4).subscribe(vi.fn());
    requests.at(-1).resolve({id: 4});
    await flush();
    expect(store.getSize()).toBe(3);

    // Unsubscribing peer 1 makes it evictable immediately
    unsub1();
    expect(store.getSize()).toBe(2);
    expect(store.getCached(1)).toBeUndefined();

    unsub3();
    unsub4();
  });

  it('never evicts in-flight entries and evicts excess once settled', async() => {
    const {requests, store} = createStoreHarness(2);

    const p1 = store.request(1, false);
    const r1 = requests.at(-1);

    const p2 = store.request(2, false);
    requests.at(-1).resolve({id: 2});
    await p2;

    const p3 = store.request(3, false);
    requests.at(-1).resolve({id: 3});
    await p3;

    // Peer 1 is still in-flight so peer 2 is evicted instead
    expect(store.getSize()).toBe(2);
    expect(store.getCached(2)).toBeUndefined();

    // Start peer 4 while peer 1 is still in-flight
    const p4 = store.request(4, false);
    const r4 = requests.at(-1);
    // Peer 3 (idle) gets evicted; peers 1 & 4 are both in-flight
    expect(store.getSize()).toBe(2);

    // Start peer 5 while peers 1 & 4 are in-flight -> all 3 pinned temporarily
    const p5 = store.request(5, false);
    const r5 = requests.at(-1);
    expect(store.getSize()).toBe(3);

    // Resolving peer 1 releases its pin and evicts it down to maxEntries (2)
    r1.resolve({id: 1});
    await p1;
    expect(store.getSize()).toBe(2);
    expect(store.getCached(1)).toBeUndefined();

    r4.resolve({id: 4});
    r5.resolve({id: 5});
    await Promise.all([p4, p5]);
    expect(store.getSize()).toBe(2);
  });
});

describe('SidebarSlider tab history cap', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('evicts oldest destroyable tabs past maxHistoryTabs while preserving non-destroyable tabs', async() => {
    vi.useFakeTimers();
    const sidebarEl = document.createElement('div');
    const sliderContainer = document.createElement('div');
    sliderContainer.className = 'sidebar-slider';
    sidebarEl.append(sliderContainer);

    const slider = new SidebarSlider({
      sidebarEl,
      navigationType: 'left',
      maxHistoryTabs: 3
    });

    const makeTab = (destroyable = true) => {
      const tab = Object.create(SliderSuperTab.prototype);
      tab.slider = slider;
      tab.destroyable = destroyable;
      tab.container = document.createElement('div');
      tab.closeBtn = document.createElement('button');
      tab.onClose = vi.fn();
      tab.onCloseAfterTimeout = vi.fn(() => {
        if(tab.destroyable) {
          slider.deleteTab(tab);
          tab.container.remove();
        }
      });
      slider.addTab(tab);
      return tab;
    };

    const pinned = makeTab(false);
    const t1 = makeTab(true);
    const t2 = makeTab(true);
    const t3 = makeTab(true);

    await slider.selectTab(pinned);
    await slider.selectTab(t1);
    await slider.selectTab(t2);
    expect(slider.getHistory()).toEqual([pinned, t1, t2]);

    await slider.selectTab(t3);
    expect(slider.getHistory()).toEqual([pinned, t2, t3]);
    expect(t1.onClose).toHaveBeenCalledTimes(1);
    expect(pinned.onClose).not.toHaveBeenCalled();

    vi.advanceTimersByTime(300);
    expect(t1.onCloseAfterTimeout).toHaveBeenCalledTimes(1);
    expect(t1.container.parentElement).toBeNull();
    expect(MAX_CACHED_SLIDER_TABS).toBe(8);
  });
});

describe('AppImManager chat stack cap', () => {
  it('evicts oldest inactive chats when stack exceeds MAX_CACHED_CHATS', () => {
    const removeByTypeSpy = vi.spyOn(appNavigationController, 'removeByType').mockImplementation(() => {});
    const manager = Object.create(AppImManager.prototype);
    manager.chats = [];

    const makeChat = (id) => ({
      id,
      container: document.createElement('div'),
      beforeDestroy: vi.fn(),
      destroy: vi.fn()
    });

    const host = document.createElement('div');
    for(let i = 0; i < MAX_CACHED_CHATS + 2; ++i) {
      const chat = makeChat(i);
      host.append(chat.container);
      manager.chats.push(chat);
    }

    const [c0, c1] = manager.chats;
    manager.evictExcessChats();

    expect(manager.chats).toHaveLength(MAX_CACHED_CHATS);
    expect(c0.beforeDestroy).toHaveBeenCalledTimes(1);
    expect(c0.destroy).toHaveBeenCalledTimes(1);
    expect(c0.container.parentElement).toBeNull();
    expect(c1.beforeDestroy).toHaveBeenCalledTimes(1);
    expect(c1.destroy).toHaveBeenCalledTimes(1);
    expect(removeByTypeSpy).toHaveBeenCalledTimes(2);
    removeByTypeSpy.mockRestore();
  });
});
