import {describe, expect, it, vi} from 'vitest';
import {shouldShowFoldersSidebar} from '@stores/foldersSidebar';

vi.mock('@lib/appImManager', () => ({
  default: {
    getPeerTyping: vi.fn(async() => null)
  }
}));

import {AutonomousDialogListBase} from '@components/autonomousDialogList/base';
import {mockBackend} from '@/tests/helpers/mockBackend';

function createFakeSortedList() {
  const items = new Map();
  return {
    totalCount: 0,
    updateTotalCount: vi.fn(),
    updateItems: vi.fn((updates) => {
      for(const [id, index] of updates) {
        const entry = items.get(id);
        if(entry) entry.index = index;
      }
    }),
    has: (key) => items.has(key),
    add: vi.fn(async(key, _element, dialog) => {
      items.set(key, {id: key, index: dialog.index_0, dialog});
    }),
    itemsLength: () => items.size,
    getSortedItems: () => [...items.values()].sort((a, b) => b.index - a.index)
  };
}

describe('All Chats pinned-only preload & Folders view regressions', () => {
  it('reconciles unpinned dialogs below preloaded pinned chats instead of dropping them via bottomIndex', async() => {
    const pinned1 = {peerId: 1, index_0: 0x7FFF0002, pFlags: {pinned: true}};
    const pinned2 = {peerId: 2, index_0: 0x7FFF0001, pFlags: {pinned: true}};
    const regular1 = {peerId: 3, index_0: 0x69500000, pFlags: {}};
    const regular2 = {peerId: 4, index_0: 0x69400000, pFlags: {}};

    const list = new AutonomousDialogListBase({
      appDialogsManager: {setLastMessageN: vi.fn()}
    });
    list.indexKey = 'index_0';
    list.sortedList = createFakeSortedList();
    list.getDialogKey = (dialog) => dialog.peerId;
    list.getDialogElement = () => null;
    list.getFilterId = () => 0;
    list.getLocalDialogs = () => [pinned1, pinned2];
    list.managers = ((__m) => { mockBackend({dialogs: {...__m.dialogsStorage}}); return __m; })({
      dialogsStorage: {
        getDialogs: vi.fn(async() => ({
          dialogs: [pinned1, pinned2, regular1, regular2],
          count: 4,
          isEnd: true
        }))
      }
    });

    list.preloadDialogs();
    await list.refreshFromStorage();

    expect(list.sortedList.itemsLength()).toBe(4);
    expect(list.sortedList.getSortedItems().map((item) => item.id)).toEqual([1, 2, 3, 4]);
    expect(list.hasReachedTheEnd).toBe(true);
    expect(list.managers.dialogsStorage.getDialogs).toHaveBeenCalledTimes(1);
  });

  it('respects Folders above chats (hasFoldersSidebar=false) even on Swift desktop', () => {
    expect(shouldShowFoldersSidebar(false, true, false, false)).toBe(false);
    expect(shouldShowFoldersSidebar(true, true, false, false)).toBe(true);
    expect(shouldShowFoldersSidebar(true, true, false, true)).toBe(false);
  });
});
