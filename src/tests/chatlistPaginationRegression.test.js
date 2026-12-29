import {afterEach, describe, expect, it, vi} from 'vitest';
import {createDeferredSortedVirtualList} from '@components/deferredSortedVirtualList';
import VerticalVirtualList from '@components/verticalVirtualList';
import {SequentialCursorFetcher} from '@helpers/sequentialCursorFetcher';

function createDialogRow(id) {
  const row = document.createElement('li');
  row.className = 'chatlist-row';
  row.dataset.peerId = String(id);
  row.textContent = `Dialog ${id}`;
  return row;
}

function makeDialogItem(idx, total = 200) {
  // Realistic large Telegram dialog sort timestamps (descending order)
  const sortTimestamp = 117863860928694 - idx * 1000;
  const row = createDialogRow(idx);
  return {
    id: -1000 - idx,
    index: sortTimestamp,
    value: {dom: {listEl: row}}
  };
}

describe('chatlist virtual pagination regression', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('invokes ListItem for null placeholder slots and replaces them when populated', () => {
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientHeight', {configurable: true, value: 216});
    let items = [{id: 0}, null, null];
    const seen = [];
    const list = VerticalVirtualList({
      scrollableHost: host,
      itemHeight: 72,
      list: () => items,
      thresholdPadding: 0,
      ListItem: ({idx, item}) => {
        seen.push({idx, item});
        const el = document.createElement('li');
        el.dataset.idx = String(idx);
        el.dataset.placeholder = item ? '0' : '1';
        return el;
      }
    });
    host.append(list);
    document.body.append(host);

    expect(seen.map((entry) => entry.idx)).toEqual([0, 1, 2]);
    expect(list.querySelectorAll('[data-placeholder="1"]')).toHaveLength(2);

    items = [{id: 0}, {id: 1}, {id: 2}];
    list.refresh();

    expect(list.querySelectorAll('[data-placeholder="1"]')).toHaveLength(0);
    expect(list.querySelectorAll('[data-placeholder="0"]')).toHaveLength(3);
    list.destroy();
  });

  it('requests and renders pages past index 20 when scrolling through a 200-dialog list', async() => {
    vi.useFakeTimers();
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientHeight', {configurable: true, value: 706});
    const allItems = Array.from({length: 200}, (_, idx) => makeDialogItem(idx, 200));
    const requested = [];
    let list;

    const fetcher = new SequentialCursorFetcher(async(cursor) => {
      const start = cursor === undefined ? 0 : allItems.findIndex((item) => item.index < cursor);
      const page = start < 0 ? [] : allItems.slice(start, start + 20);
      const nextCursor = page.length ? page[page.length - 1].index : cursor;
      list.setWasAtLeastOnceFetched(true);
      list.addItems(page);
      list.setTotalCount(allItems.length);
      return {
        cursor: nextCursor,
        count: page.length,
        totalCount: list.itemsLength()
      };
    });

    list = createDeferredSortedVirtualList({
      scrollable: host,
      getItemElement: (value) => value.dom.listEl,
      requestItemForIdx: (idx, itemsLength) => {
        requested.push({idx, itemsLength});
        fetcher.fetchUntil(idx + 1, itemsLength);
      },
      sortWith: (a, b) => b - a,
      itemSize: 72
    });

    host.append(list.list);
    document.body.append(host);

    // Initial page load (items 0..19)
    fetcher.fetchUntil(1);
    await vi.advanceTimersByTimeAsync(20);

    expect(list.itemsLength()).toBe(20);
    expect(list.list.style.height).toBe(`${200 * 72 + 8}px`);

    // Scroll past index 19 (y = 1500)
    host.scrollTop = 1500;
    host.dispatchEvent(new Event('scroll'));
    await vi.advanceTimersByTimeAsync(20);

    expect(requested.length).toBeGreaterThan(0);
    // Must request slot indices (e.g. 20..36), never raw dialog sort timestamps
    expect(requested.every(({idx}) => idx >= 0 && idx < allItems.length)).toBe(true);
    expect(list.itemsLength()).toBe(40);
    expect(host.querySelectorAll('.loading-dialog-skeleton')).toHaveLength(0);
    expect(host.querySelector('[data-peer-id="20"]')).not.toBeNull();
    expect(host.querySelector('[data-peer-id="25"]')).not.toBeNull();

    // Scroll further down (y = 3000)
    host.scrollTop = 3000;
    host.dispatchEvent(new Event('scroll'));
    await vi.advanceTimersByTimeAsync(20);

    expect(list.itemsLength()).toBe(60);
    expect(host.querySelectorAll('.loading-dialog-skeleton')).toHaveLength(0);
    expect(host.querySelector('[data-peer-id="41"]')).not.toBeNull();
    expect(host.querySelector('[data-peer-id="45"]')).not.toBeNull();

    list.dispose();
  });

  it('subtracts pinnedItems.length from requested slot index and does not regress revealIdx on repeat fetches', () => {
    vi.useFakeTimers();
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientHeight', {configurable: true, value: 360});
    const requested = [];
    const list = createDeferredSortedVirtualList({
      scrollable: host,
      getItemElement: (value) => value.dom.listEl,
      requestItemForIdx: (idx, itemsLength) => requested.push({idx, itemsLength}),
      sortWith: (a, b) => b - a,
      itemSize: 72
    });
    host.append(list.list);
    document.body.append(host);

    const pinnedRow = createDialogRow('archive');
    list.addPinnedItems([{id: 'archive', index: 0, value: {dom: {listEl: pinnedRow}}}]);
    const page1 = Array.from({length: 20}, (_, idx) => makeDialogItem(idx, 100));
    list.setWasAtLeastOnceFetched(true);
    list.addItems(page1);
    list.setTotalCount(100);
    vi.advanceTimersByTime(20);

    expect(host.querySelectorAll('.loading-dialog-skeleton')).toHaveLength(0);

    // Repeating setWasAtLeastOnceFetched(true) on a subsequent page must not hide already-revealed items
    list.setWasAtLeastOnceFetched(true);
    expect(host.querySelectorAll('.loading-dialog-skeleton')).toHaveLength(0);

    // Scroll to show slot index 21 (which is unpinned dialog index 20 when 1 pinned item precedes it)
    host.scrollTop = 1440;
    host.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(20);

    expect(requested.some(({idx, itemsLength}) => idx === 20 && itemsLength === 20)).toBe(true);
    list.dispose();
  });

  it('keeps reused DOM elements mounted with zero gaps when an item moves upward on incoming message', () => {
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientHeight', {configurable: true, value: 500});
    host.scrollTop = 0;

    const itemA = {id: 'a', el: createDialogRow('a')};
    const itemB = {id: 'b', el: createDialogRow('b')};
    const itemC = {id: 'c', el: createDialogRow('c')};
    itemA.el.destroy = vi.fn();
    itemB.el.destroy = vi.fn();
    itemC.el.destroy = vi.fn();

    let items = [itemA, itemB, itemC];
    const vlist = VerticalVirtualList({
      itemHeight: 72,
      list: () => items,
      scrollableHost: host,
      ListItem: ({item}) => item.el
    });
    host.append(vlist);
    document.body.append(host);

    expect(vlist.children).toHaveLength(3);
    expect(itemC.el.style.top).toBe('144px');

    // Move itemC to index 0 (simulating an incoming message bumping a dialog up)
    items = [itemC, itemA, itemB];
    vlist.refresh();

    expect(vlist.children).toHaveLength(3);
    expect(itemC.el.parentElement).toBe(vlist);
    expect(itemA.el.parentElement).toBe(vlist);
    expect(itemB.el.parentElement).toBe(vlist);
    expect(itemC.el.style.top).toBe('0px');
    expect(itemA.el.style.top).toBe('72px');
    expect(itemB.el.style.top).toBe('144px');
    expect(itemC.el.destroy).not.toHaveBeenCalled();
    expect(itemA.el.destroy).not.toHaveBeenCalled();
    expect(itemB.el.destroy).not.toHaveBeenCalled();

    vlist.destroy();
  });
});
