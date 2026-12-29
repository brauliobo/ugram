import {describe, expect, it} from 'vitest';
import {createDeferredSortedVirtualList} from '@components/deferredSortedVirtualList';
import {foldersAndUnreadMethods} from '@lib/storages/dialogs/foldersAndUnread';

describe('Chatlist hover (no inline --background override) & sub-second stable ordering', () => {
  it('never stamps inline --background on virtual list items so CSS :hover and .active apply on unpinned chats', () => {
    const scrollable = document.createElement('div');
    Object.defineProperty(scrollable, 'clientHeight', {value: 600, configurable: true});
    const elements = new Map();

    const vlist = createDeferredSortedVirtualList({
      scrollable,
      itemSize: 62,
      sortWith: (a, b) => b - a,
      getItemElement: (value, id) => {
        let el = elements.get(id);
        if(!el) {
          el = document.createElement('a');
          el.className = 'row chatlist-chat';
          el.dataset.peerId = String(id);
          elements.set(id, el);
        }
        return el;
      }
    });

    vlist.addPinnedItems([{id: 1, index: 1000, value: {peerId: 1}}]);
    vlist.addItems([
      {id: 2, index: 500, value: {peerId: 2}},
      {id: 3, index: 400, value: {peerId: 3}}
    ]);

    for(const el of elements.values()) {
      expect(el.style.getPropertyValue('--background')).toBe('');
      expect(el.getAttribute('style') || '').not.toContain('--background');
    }

    vlist.dispose();
  });

  it('keeps deterministic order when updating same-index items instead of flip-flopping on click', () => {
    const scrollable = document.createElement('div');
    Object.defineProperty(scrollable, 'clientHeight', {value: 600, configurable: true});

    const vlist = createDeferredSortedVirtualList({
      scrollable,
      itemSize: 62,
      sortWith: (a, b) => b - a,
      getItemElement: (_value, id) => {
        const el = document.createElement('a');
        el.dataset.peerId = String(id);
        return el;
      }
    });

    const sameIndex = 1767006780 * 0x10000 + 100;
    vlist.addItems([
      {id: -1001, index: sameIndex, value: {peerId: -1001}},
      {id: -1002, index: sameIndex, value: {peerId: -1002}}
    ]);
    const initialOrder = vlist.sortedItems().map((item) => item.id);

    // Re-updating the first item (e.g. clicking it / marking read) must NOT swap order
    vlist.addItems([{id: initialOrder[0], index: sameIndex, value: {peerId: initialOrder[0]}}]);
    expect(vlist.sortedItems().map((item) => item.id)).toEqual(initialOrder);

    vlist.addItems([{id: initialOrder[1], index: sameIndex, value: {peerId: initialOrder[1]}}]);
    expect(vlist.sortedItems().map((item) => item.id)).toEqual(initialOrder);

    vlist.dispose();
  });

  it('preserves existing sub-second dialog index on re-index when activity second is unchanged', () => {
    const ctx = {
      dialogsNum: 0,
      timeManager: {getServerTimeOffset: () => 0},
      generateDialogIndex: foldersAndUnreadMethods.generateDialogIndex
    };

    const sameSecond = 1767006780;
    const idxA = ctx.generateDialogIndex(sameSecond, false);
    const idxB = ctx.generateDialogIndex(sameSecond, false);
    expect(idxB).toBeGreaterThan(idxA);

    // Re-indexing chat A at the same second (e.g. clicking/reading it) keeps its exact sub-second slot
    const idxAAfterClick = ctx.generateDialogIndex(sameSecond, false, idxA);
    expect(idxAAfterClick).toBe(idxA);
    expect(idxB).toBeGreaterThan(idxAAfterClick);

    // A genuinely newer message in a later second still moves ahead
    const idxANewer = ctx.generateDialogIndex(sameSecond + 1, false, idxA);
    expect(idxANewer).toBeGreaterThan(idxB);
  });
});
