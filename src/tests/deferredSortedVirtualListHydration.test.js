import {afterEach, describe, expect, it, vi} from 'vitest';
import {createDeferredSortedVirtualList} from '@components/deferredSortedVirtualList';

describe('deferred sorted virtual list hydration', () => {
  afterEach(() => vi.useRealTimers());

  it('replaces a visible skeleton after its deferred item is revealed', () => {
    vi.useFakeTimers();
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientHeight', {configurable: true, value: 160});
    const dialogRow = document.createElement('li');
    dialogRow.className = 'hydrated-dialog-row';
    const list = createDeferredSortedVirtualList({
      getItemElement: () => dialogRow,
      requestItemForIdx: () => {},
      scrollable: host,
      sortWith: (a, b) => a - b,
      itemSize: 72
    });

    host.append(list.list);
    document.body.append(host);

    try {
      list.setTotalCount(1);
      list.setWasAtLeastOnceFetched(true);
      list.addItems([{id: 'hydration-peer', index: 0, value: {dom: {listEl: dialogRow}}}]);

      expect(host.querySelectorAll('.loading-dialog-skeleton')).toHaveLength(1);

      vi.advanceTimersByTime(20);

      expect(host.querySelectorAll('.loading-dialog-skeleton')).toHaveLength(0);
      expect(host.querySelector('.hydrated-dialog-row')).toBe(dialogRow);
    } finally {
      list.dispose();
      host.remove();
    }
  });
});
