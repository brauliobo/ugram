import {DIALOG_LIST_ROW_HEIGHT} from '@components/autonomousDialogList/constants';
import LoadingDialogSkeleton from '@components/loadingDialogSkeleton';
import VerticalVirtualList from '@components/verticalVirtualList';
import styles from '@components/deferredSortedVirtualList.module.scss';

const EXTRA_ITEMS_TO_KEEP = 50;

export function getNextRevealIdx(queued) {
  let max = -1;
  for(const idx of queued) {
    if(idx > max) {
      max = idx;
    }
  }
  return max < 0 ? null : max + 1;
}

export const createDeferredSortedVirtualList = (args) => {
  const {
    scrollable,
    getItemElement,
    getItemHeight,
    onItemUnmount,
    onItemDiscard,
    onListShrinked,
    requestItemForIdx,
    sortWith,
    itemSize,
    onListLengthChange,
    noAvatar,
    extraPaddingBottom = 8
  } = args;
  const itemHeight = Number.isFinite(Number(itemSize)) && Number(itemSize) > 0 ? Number(itemSize) : DIALOG_LIST_ROW_HEIGHT;
  let items = [];
  let pinnedItems = [];
  const itemsById = new Map();
  const pinnedById = new Map();
  let sortedItemsCache = null;
  let totalCount = 0;
  let wasAtLeastOnceFetched = false;
  let revealIdx = Infinity;
  let blockedAnimationCount = 0;
  let disposed = false;
  let shrinkTimeout;
  let revealTimeout;
  const queuedToBeRevealed = new Set();
  const renderedItems = new Map();

  const compareItems = (a, b) => {
    const diff = sortWith(a.index, b.index);
    if(diff !== 0) {
      return diff;
    }
    if(a.id === b.id) {
      return 0;
    }
    return a.id > b.id ? -1 : 1;
  };
  const invalidateSortedCache = () => {
    sortedItemsCache = null;
  };
  const getSortedItemsInternal = () => {
    if(!sortedItemsCache) {
      sortedItemsCache = items.slice().sort(compareItems);
    }
    return sortedItemsCache;
  };
  const sortedItems = () => getSortedItemsInternal().slice();
  const itemsMap = () => {
    const map = new Map();
    for(let i = 0; i < pinnedItems.length; ++i) {
      map.set(pinnedItems[i].id, pinnedItems[i].value);
    }
    const sorted = getSortedItemsInternal();
    for(let i = 0; i < sorted.length; ++i) {
      map.set(sorted[i].id, sorted[i].value);
    }
    return map;
  };
  const getVirtualCount = () => Math.max(totalCount + pinnedItems.length, pinnedItems.length + items.length);
  const getVirtualItem = (index) => {
    if(index < pinnedItems.length) {
      return pinnedItems[index] || null;
    }
    return getSortedItemsInternal()[index - pinnedItems.length] || null;
  };
  const discard = (discarded) => {
    if(!onItemDiscard) {
      return;
    }
    for(const item of discarded) {
      onItemDiscard(item.value);
    }
  };
  const setListLength = () => onListLengthChange?.();
  const requestReveal = (index) => {
    queuedToBeRevealed.add(index);
    if(revealTimeout !== undefined) {
      return;
    }
    revealTimeout = self.setTimeout(() => {
      revealTimeout = undefined;
      const next = getNextRevealIdx(queuedToBeRevealed);
      queuedToBeRevealed.clear();
      if(next !== null) {
        revealIdx = Math.max(revealIdx, next);
        list.refresh?.();
      }
    }, 1000 / 60 / 2);
  };
  const isItemRevealed = (index) => index < revealIdx;
  const discardAndRemoveRendered = (discarded) => discard(discarded);
  const createListItem = (listItem, index) => {
    if(!listItem || !isItemRevealed(index)) {
      if(!listItem) {
        requestItemForIdx?.(Math.max(0, index - pinnedItems.length), items.length);
      } else {
        requestReveal(index);
      }
      return LoadingDialogSkeleton({class: styles.Item, style: {top: `${index * itemHeight}px`}, seed: index, size: itemSize, noAvatar});
    }
    const element = getItemElement(listItem.value, listItem.id);
    if(!element) {
      return element;
    }
    element.classList.add(styles.Item);
    return element;
  };
  const virtualListProps = {
    ref: (element) => {
      list = element;
    },
    class: 'chatlist virtual-chatlist',
    itemHeight,
    getFirstItemHeight: getItemHeight ? (firstItem) => firstItem ? getItemHeight(firstItem.value) : undefined : undefined,
    itemCount: getVirtualCount,
    getItem: getVirtualItem,
    forceHostHeight: !wasAtLeastOnceFetched,
    animate: true,
    scrollableHost: scrollable,
    thresholdPadding: itemHeight * 4,
    extraPaddingBottom,
    getItemRenderKey: ({idx}) => isItemRevealed(idx),
    onItemUnmount: (index, item, element) => {
      if(renderedItems.get(index)?.element === element) {
        renderedItems.delete(index);
      }
      if(item && !element.classList.contains('loading-dialog-skeleton')) {
        onItemUnmount?.(item.value);
      }
    },
    onVisibleItemsChange: (visible) => {
      for(const index of renderedItems.keys()) {
        if(!visible.has(index)) {
          renderedItems.delete(index);
        }
      }
    },
    ListItem: ({idx, item, top}) => {
      const element = createListItem(item, idx);
      if(element) {
        element.style.top = `${top}px`;
        renderedItems.set(idx, {item, element});
      }
      return element;
    }
  };
  let list;
  const virtualList = VerticalVirtualList(virtualListProps);
  const refresh = () => {
    virtualListProps.forceHostHeight = !wasAtLeastOnceFetched;
    virtualList.refresh?.();
  };
  list = virtualList;
  const addItems = (newItems) => {
    if(!newItems.length) {
      return;
    }
    const replaced = [];
    let rebuiltArray = false;
    for(let i = 0; i < newItems.length; ++i) {
      const next = newItems[i];
      const existing = itemsById.get(next.id);
      if(existing) {
        if(existing.value !== next.value) {
          replaced.push(existing);
        }
        itemsById.set(next.id, next);
        rebuiltArray = true;
      } else {
        itemsById.set(next.id, next);
        items.push(next);
      }
    }
    if(rebuiltArray) {
      items = Array.from(itemsById.values());
    }
    invalidateSortedCache();
    discardAndRemoveRendered(replaced);
    refresh();
  };
  const addPinnedItems = (newItems) => {
    if(!newItems.length) {
      return;
    }
    const replaced = [];
    for(let i = 0; i < newItems.length; ++i) {
      const next = newItems[i];
      const existing = pinnedById.get(next.id);
      if(existing && existing.value !== next.value) {
        replaced.push(existing);
      }
      pinnedById.delete(next.id);
      pinnedById.set(next.id, next);
    }
    pinnedItems = Array.from(pinnedById.values());
    discardAndRemoveRendered(replaced);
    refresh();
  };
  const ensurePinnedItems = (newItems) => {
    let added = false;
    for(let i = 0; i < newItems.length; ++i) {
      const next = newItems[i];
      if(!pinnedById.has(next.id)) {
        pinnedById.set(next.id, next);
        pinnedItems.push(next);
        added = true;
      }
    }
    if(added) {
      refresh();
    }
  };
  const removePinnedItem = (id) => {
    const existing = pinnedById.get(id);
    if(!existing) {
      return false;
    }
    pinnedById.delete(id);
    pinnedItems = pinnedItems.filter((item) => item.id !== id);
    discardAndRemoveRendered([existing]);
    refresh();
    return true;
  };
  const removeItem = (id) => {
    const existing = itemsById.get(id);
    if(!existing) {
      return false;
    }
    itemsById.delete(id);
    items = items.filter((item) => item.id !== id);
    invalidateSortedCache();
    discardAndRemoveRendered([existing]);
    refresh();
    return true;
  };
  const updateItem = (id, index) => {
    const item = itemsById.get(id);
    if(item && item.index !== index) {
      item.index = index;
      invalidateSortedCache();
      refresh();
    }
  };
  const updateItems = (entries) => {
    if(!entries?.length) {
      return;
    }
    let changed = false;
    for(let i = 0; i < entries.length; ++i) {
      const [id, index] = entries[i];
      const item = itemsById.get(id);
      if(item && item.index !== index) {
        item.index = index;
        changed = true;
      }
    }
    if(changed) {
      invalidateSortedCache();
      refresh();
    }
  };
  const clear = () => {
    const discarded = [...pinnedItems, ...items];
    items = [];
    pinnedItems = [];
    itemsById.clear();
    pinnedById.clear();
    invalidateSortedCache();
    totalCount = 0;
    wasAtLeastOnceFetched = false;
    revealIdx = Infinity;
    queuedToBeRevealed.clear();
    discardAndRemoveRendered(discarded);
    refresh();
  };
  const checkShrink = () => {
    shrinkTimeout = undefined;
    let maxVisible = 0;
    for(const index of renderedItems.keys()) {
      if(index > maxVisible) {
        maxVisible = index;
      }
    }
    const toKeep = maxVisible - pinnedItems.length + EXTRA_ITEMS_TO_KEEP;
    if(items.length <= toKeep) {
      return;
    }
    const sorted = getSortedItemsInternal();
    const discarded = sorted.slice(toKeep);
    items = sorted.slice(0, toKeep);
    for(let i = 0; i < discarded.length; ++i) {
      itemsById.delete(discarded[i].id);
    }
    sortedItemsCache = items;
    revealIdx = Math.min(revealIdx, pinnedItems.length + toKeep);
    discardAndRemoveRendered(discarded);
    onListShrinked?.();
    refresh();
  };
  const scheduleShrink = () => {
    if(shrinkTimeout !== undefined) {
      clearTimeout(shrinkTimeout);
    }
    shrinkTimeout = self.setTimeout(checkShrink, 400);
  };
  const originalRefresh = virtualList.refresh;
  virtualList.refresh = () => {
    originalRefresh?.();
    scheduleShrink();
  };
  const dispose = () => {
    if(disposed) {
      return;
    }
    disposed = true;
    clearTimeout(shrinkTimeout);
    clearTimeout(revealTimeout);
    virtualList.destroy?.();
    discardAndRemoveRendered([...pinnedItems, ...items]);
    itemsById.clear();
    pinnedById.clear();
    invalidateSortedCache();
  };
  return {
    dispose,
    list,
    setTotalCount: (value) => {
      const nextCount = typeof value === 'function' ? value(totalCount) : value;
      if(nextCount === totalCount) {
        return;
      }
      totalCount = nextCount;
      refresh();
    },
    sortedItems,
    itemsLength: () => items.length,
    addItems,
    addPinnedItems,
    ensurePinnedItems,
    removePinnedItem,
    updateItem,
    updateItems,
    removeItem,
    setWasAtLeastOnceFetched: (value) => {
      if(wasAtLeastOnceFetched === value) {
        return;
      }
      wasAtLeastOnceFetched = value;
      revealIdx = value ? pinnedItems.length + items.length : Infinity;
      refresh();
    },
    blockAnimation: () => {
      blockedAnimationCount++;
      virtualListProps.animate = false;
      const release = () => {
        blockedAnimationCount = Math.max(0, blockedAnimationCount - 1);
        virtualListProps.animate = blockedAnimationCount === 0;
        refresh();
      };
      return release;
    },
    clear,
    has: (id) => pinnedById.has(id) || itemsById.has(id),
    get: (id) => (pinnedById.get(id) ?? itemsById.get(id))?.value,
    getAll: () => itemsMap()
  };
};
