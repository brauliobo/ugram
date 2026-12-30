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
  const sortedItems = () => items.slice().sort(compareItems);
  const itemsMap = () => new Map([...pinnedItems, ...sortedItems()].map((item) => [item.id, item.value]));
  const fullItems = () => {
    const realItems = [...pinnedItems, ...sortedItems()];
    return new Array(Math.max(totalCount + pinnedItems.length, realItems.length)).fill(null).map((_, index) => realItems[index] || null);
  };
  const discard = (discarded) => {
    if(!onItemDiscard) {
      return;
    }
    for(const item of discarded) {
      onItemDiscard(item.value);
    }
  };
  const replacedBy = (previous, newItems) => {
    const values = new Map(newItems.map((item) => [item.id, item.value]));
    return previous.filter((item) => values.has(item.id) && values.get(item.id) !== item.value);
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
    list: [],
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
    virtualListProps.list = fullItems();
    virtualList.refresh?.();
  };
  list = virtualList;
  const addItems = (newItems) => {
    if(!newItems.length) {
      return;
    }
    const byId = new Map(newItems.map((item) => [item.id, item]));
    const replaced = replacedBy(items, newItems);
    const updated = [];
    const seen = new Set();
    for(const existing of items) {
      if(byId.has(existing.id)) {
        updated.push(byId.get(existing.id));
        seen.add(existing.id);
      } else {
        updated.push(existing);
      }
    }
    for(const item of newItems) {
      if(!seen.has(item.id)) {
        updated.push(item);
        seen.add(item.id);
      }
    }
    items = updated;
    discardAndRemoveRendered(replaced);
    refresh();
  };
  const addPinnedItems = (newItems) => {
    if(!newItems.length) {
      return;
    }
    const ids = new Set(newItems.map((item) => item.id));
    const replaced = replacedBy(pinnedItems, newItems);
    pinnedItems = [...pinnedItems.filter((item) => !ids.has(item.id)), ...newItems];
    discardAndRemoveRendered(replaced);
    refresh();
  };
  const ensurePinnedItems = (newItems) => {
    const ids = new Set(pinnedItems.map((item) => item.id));
    pinnedItems = [...pinnedItems, ...newItems.filter((item) => !ids.has(item.id))];
    refresh();
  };
  const removePinnedItem = (id) => {
    const discarded = pinnedItems.filter((item) => item.id === id);
    if(!discarded.length) {
      return false;
    }
    pinnedItems = pinnedItems.filter((item) => item.id !== id);
    discardAndRemoveRendered(discarded);
    refresh();
    return true;
  };
  const removeItem = (id) => {
    const discarded = items.filter((item) => item.id === id);
    if(!discarded.length) {
      return false;
    }
    items = items.filter((item) => item.id !== id);
    discardAndRemoveRendered(discarded);
    refresh();
    return true;
  };
  const updateItem = (id, index) => {
    const item = items.find((value) => value.id === id);
    if(item) {
      item.index = index;
      refresh();
    }
  };
  const updateItems = (entries) => {
    if(!entries?.length) {
      return;
    }
    const byId = new Map(items.map((value) => [value.id, value]));
    let changed = false;
    for(let i = 0; i < entries.length; ++i) {
      const [id, index] = entries[i];
      const item = byId.get(id);
      if(item && item.index !== index) {
        item.index = index;
        changed = true;
      }
    }
    if(changed) {
      refresh();
    }
  };
  const clear = () => {
    const discarded = [...pinnedItems, ...items];
    items = [];
    pinnedItems = [];
    totalCount = 0;
    wasAtLeastOnceFetched = false;
    revealIdx = Infinity;
    queuedToBeRevealed.clear();
    discardAndRemoveRendered(discarded);
    refresh();
  };
  const checkShrink = () => {
    shrinkTimeout = undefined;
    const maxVisible = Math.max(0, ...Array.from(renderedItems.keys()));
    const toKeep = maxVisible - pinnedItems.length + EXTRA_ITEMS_TO_KEEP;
    if(items.length <= toKeep) {
      return;
    }
    const sorted = sortedItems();
    const discarded = sorted.slice(toKeep);
    items = sorted.slice(0, toKeep);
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
  };
  return {
    dispose,
    list,
    setTotalCount: (value) => {
      totalCount = typeof value === 'function' ? value(totalCount) : value;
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
    has: (id) => itemsMap().has(id),
    get: (id) => itemsMap().get(id),
    getAll: () => itemsMap()
  };
};
