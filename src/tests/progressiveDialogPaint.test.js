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

import {AppDialogsManager} from '@lib/appDialogsManager';
import {AutonomousDialogListBase} from '@components/autonomousDialogList/base';
import {AutonomousDialogList} from '@components/autonomousDialogList/dialogs';
import {createDeferredSortedVirtualList} from '@components/deferredSortedVirtualList';

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {promise, resolve, reject};
}

function createRow(id) {
  const li = document.createElement('li');
  li.className = 'chatlist-chat';
  li.dataset.peerId = String(id);
  li.textContent = `Chat ${id}`;
  return li;
}

describe('progressive dialog paint', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('does not block batch loadPromises on slow initDialog hydration while preserving onInitPromise', () => {
    const slowInit = createDeferred();
    const fakeDialogElement = {
      dom: {listEl: createRow(101)},
      middlewareHelper: {onDestroy: vi.fn()}
    };
    const manager = Object.create(AppDialogsManager.prototype);
    manager.addDialogNew = vi.fn(() => fakeDialogElement);
    manager.initDialog = vi.fn(() => slowInit.promise);
    manager.lazyLoadQueue = undefined;

    const batchLoadPromises = [];
    const onInitPromise = vi.fn();
    const batchResult = manager.addListDialog({
      peerId: 101,
      isBatch: true,
      loadPromises: batchLoadPromises,
      onInitPromise
    });

    expect(batchResult).toBe(fakeDialogElement);
    expect(batchLoadPromises).toHaveLength(0);
    expect(onInitPromise).toHaveBeenCalledWith(slowInit.promise);

    const nonBatchLoadPromises = [];
    manager.addListDialog({
      peerId: 101,
      isBatch: false,
      loadPromises: nonBatchLoadPromises
    });
    expect(nonBatchLoadPromises).toEqual([slowInit.promise]);
  });

  it('streams ready dialog rows and detaches placeholder before slow items in the same page finish', async() => {
    const slowItem = createDeferred();
    const committed = [];
    const placeholder = {detach: vi.fn()};

    const list = Object.create(AutonomousDialogListBase.prototype);
    Object.assign(list, {
      indexKey: 'index_0',
      appDialogsManager: {isFirstDialogsLoad: false},
      placeholder,
      checkForDialogsPlaceholder: vi.fn(),
      guessLoadCount: () => 20,
      getDialogKey: (dialog) => dialog.peerId,
      dialogsFetcher: vi.fn().mockResolvedValue({
        dialogs: [
          {peerId: 1, index_0: 300},
          {peerId: 2, index_0: 200},
          {peerId: 3, index_0: 100}
        ],
        count: 10,
        isEnd: false
      }),
      sortedList: {
        createItemForKey: vi.fn((key) => {
          if(key === 3) {
            return slowItem.promise;
          }
          return Promise.resolve({id: key, index: 400 - key * 100, value: {dom: {listEl: createRow(key)}}});
        }),
        addDeferredItems: vi.fn((items, totalCount) => {
          committed.push({ids: items.map((item) => item.id), totalCount});
        }),
        itemsLength: () => committed.reduce((acc, batch) => acc + batch.ids.length, 0)
      }
    });

    const loadPromise = list.loadDialogsInner({
      offsetIndex: undefined,
      removePlaceholder: true,
      canFinish: () => true
    });

    // Flush microtasks so fast dialogs (1, 2) commit while dialog 3 is still pending
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(list.loadedDialogsAtLeastOnce).toBe(true);
    expect(committed).toEqual([{ids: [1, 2], totalCount: 10}]);
    expect(placeholder.detach).toHaveBeenCalledTimes(1);
    expect(placeholder.detach).toHaveBeenCalledWith(2);

    // Now resolve the slow dialog; it commits progressively without re-blocking earlier rows
    slowItem.resolve({id: 3, index: 100, value: {dom: {listEl: createRow(3)}}});
    const result = await loadPromise;

    expect(committed).toEqual([
      {ids: [1, 2], totalCount: 10},
      {ids: [3], totalCount: 10}
    ]);
    expect(result).toEqual({
      cursor: 100,
      count: 3,
      totalCount: 3
    });
  });

  it('does not block first paint or placeholder detach behind slow archive hydration or community projection', async() => {
    const slowArchive = createDeferred();
    const slowProjection = createDeferred();
    const placeholder = {detach: vi.fn()};
    const unblock = vi.fn();

    const baseLoad = vi.spyOn(AutonomousDialogListBase.prototype, 'loadDialogsInner').mockImplementation(async function({removePlaceholder}) {
      if(removePlaceholder) {
        this.placeholder?.detach(2);
      }
      return {cursor: 200, count: 2, totalCount: 2};
    });

    const list = Object.create(AutonomousDialogList.prototype);
    Object.assign(list, {
      placeholder,
      sortedList: {
        blockAnimation: vi.fn(() => unblock),
        itemsLength: () => 2
      },
      ensureArchiveDialogHydrated: vi.fn(() => slowArchive.promise),
      scheduleCommunityProjection: vi.fn(() => slowProjection.promise)
    });

    const result = await list.loadDialogsInner({
      offsetIndex: 0,
      canFinish: () => true
    });

    expect(result).toEqual({cursor: 200, count: 2, totalCount: 2});
    expect(baseLoad).toHaveBeenCalledWith(expect.objectContaining({removePlaceholder: true}));
    expect(placeholder.detach).toHaveBeenCalledWith(2);
    expect(list.ensureArchiveDialogHydrated).toHaveBeenCalledTimes(1);
    expect(list.scheduleCommunityProjection).toHaveBeenCalledTimes(1);
    expect(unblock).toHaveBeenCalledTimes(1);
  });

  it('reveals pre-loaded rows immediately with pinned items present while keeping unfetched slots as skeletons', () => {
    vi.useFakeTimers();
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientHeight', {configurable: true, value: 360});

    const list = createDeferredSortedVirtualList({
      scrollable: host,
      getItemElement: (value) => value.dom.listEl,
      requestItemForIdx: () => {},
      sortWith: (a, b) => b - a,
      itemSize: 72
    });
    host.append(list.list);
    document.body.append(host);

    try {
      const archiveRow = createRow('archive');
      const row1 = createRow(1);
      const row2 = createRow(2);

      // Pinned item + first two rows added before setWasAtLeastOnceFetched(true)
      list.addPinnedItems([{id: 'archive', index: 0, value: {dom: {listEl: archiveRow}}}]);
      list.addItems([
        {id: 1, index: 200, value: {dom: {listEl: row1}}},
        {id: 2, index: 100, value: {dom: {listEl: row2}}}
      ]);
      list.setTotalCount(10);
      list.setWasAtLeastOnceFetched(true);

      // All 3 loaded rows (archive + 2 dialogs) are visible immediately with zero timer wait,
      // while remaining unfetched slots render skeletons
      expect(host.querySelector('[data-peer-id="archive"]')).toBe(archiveRow);
      expect(host.querySelector('[data-peer-id="1"]')).toBe(row1);
      expect(host.querySelector('[data-peer-id="2"]')).toBe(row2);
      expect(host.querySelectorAll('.loading-dialog-skeleton').length).toBeGreaterThan(0);
    } finally {
      list.dispose();
      host.remove();
    }
  });

  it('does not stop at a partial pinned-only local snapshot and immediately fetches the full page from dialogsStorage', async() => {
    const added = [];
    const remoteDialogs = Array.from({length: 20}, (_, idx) => ({peerId: idx + 1, index_0: 1000 - idx}));
    const getDialogs = vi.fn().mockResolvedValue({dialogs: remoteDialogs, count: 20, isEnd: false});
    const list = Object.create(AutonomousDialogListBase.prototype);
    Object.assign(list, {
      indexKey: 'index_0',
      skipMigrated: true,
      getFilterId: () => 0,
      getLocalDialogs: () => remoteDialogs.slice(0, 4),
      getDialogKey: (dialog) => dialog.peerId,
      sortedList: {
        add: vi.fn((key) => added.push(key))
      },
      managers: {
        dialogsStorage: {getDialogs}
      }
    });

    const page = await list.dialogsFetcher(undefined, 20);
    expect(added).toEqual([1, 2, 3, 4]);
    expect(getDialogs).toHaveBeenCalledOnce();
    expect(page.dialogs).toHaveLength(20);
  });
});
