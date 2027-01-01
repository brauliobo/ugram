import {moveRow, rowPosition} from '@components/chatlistMotion';
import {getInterfaceScaleFactor, INTERFACE_SCALE_CHANGE_EVENT} from '@helpers/interfaceAppearance';

function getItemHeight(value) {
  const height = Number(value);
  return Number.isFinite(height) && height > 0 ? height : 64;
}

export default function VerticalVirtualList(props = {}) {
  const list = document.createElement('ul');
  const baseItemHeight = getItemHeight(props.itemHeight);
  let scale = getInterfaceScaleFactor();
  const getScaledHeight = (base) => Math.round(base * scale);
  let itemHeight = getScaledHeight(baseItemHeight);
  const rendered = new Map();
  const scrollableHost = props.scrollableHost;
  let disposed = false;
  let reconciling = false;
  let needsReconcile = false;
  let scrollRaf = 0;
  let rangeStart = 0;
  let rangeEnd = 0;
  let firstHeight = itemHeight;
  let hostHeight = scrollableHost?.clientHeight || 0;
  let scrollTop = scrollableHost?.scrollTop || 0;
  let lastListHeight = -1;

  list.className = props.class || '';
  if(props.ref) {
    props.ref(list);
  }

  const getItems = () => typeof props.list === 'function' ? props.list() : props.list || [];
  const getCount = (items) => {
    if(typeof props.itemCount === 'function') {
      return Math.max(0, props.itemCount() | 0);
    }
    return items.length;
  };
  const readItem = (items, index) => {
    if(typeof props.getItem === 'function') {
      return props.getItem(index);
    }
    return items[index];
  };
  const getFirstHeight = (items, count) => {
    if(!count || !props.getFirstItemHeight) {
      return itemHeight;
    }
    const custom = props.getFirstItemHeight(readItem(items, 0));
    return Number.isFinite(custom) && custom > 0 ? getScaledHeight(custom) : itemHeight;
  };
  const getItemTop = (index) => index === 0 ? 0 : firstHeight + (index - 1) * itemHeight;
  const getHeight = (count) => {
    if(props.forceHostHeight) {
      return hostHeight;
    }
    if(!count) {
      return 0;
    }
    return firstHeight + (count - 1) * itemHeight + (props.extraPaddingBottom || 0);
  };
  const destroyRecord = (index, record, notify = true) => {
    record.element.destroy?.();
    record.element.remove();
    if(notify) {
      props.onItemUnmount?.(index, record.item, record.element);
    }
  };
  const reconcile = (scrollOnly = false) => {
    if(disposed) {
      return;
    }
    if(reconciling) {
      needsReconcile = true;
      return;
    }
    reconciling = true;
    try {
      const usesVirtualAccessor = typeof props.itemCount === 'function' && typeof props.getItem === 'function';
      const items = usesVirtualAccessor ? null : getItems();
      const count = getCount(items);
      const nextFirstHeight = getFirstHeight(items, count);
      if(nextFirstHeight !== firstHeight) {
        firstHeight = nextFirstHeight;
        scrollOnly = false;
      }
      const heightDelta = itemHeight - firstHeight;
      const padding = Math.ceil((props.thresholdPadding ?? itemHeight * 4) / itemHeight);
      const first = Math.max(0, Math.floor((scrollTop + heightDelta) / itemHeight));
      const start = scrollTop < firstHeight ? 0 : Math.max(0, first - padding);
      const end = Math.min(count, first + Math.ceil(hostHeight / itemHeight) + 1 + padding);
      if(scrollOnly && start === rangeStart && end === rangeEnd) {
        return;
      }
      rangeStart = start;
      rangeEnd = end;
      const visible = props.onVisibleItemsChange ? new Set() : null;
      const stale = [];
      const activeElements = new Set();
      const previousTops = new Map();
      const mounts = [];

      // Phase 1: detach stale/out-of-range indices from `rendered` before mounting,
      // deferring DOM removal until Phase 3 so reused DOM elements moving across
      // indices (e.g. a dialog jumping up on an incoming message) are never removed
      // after being mounted at their new index.
      for(const [index, record] of rendered.entries()) {
        if(index < start || index >= end) {
          rendered.delete(index);
          stale.push([index, record]);
          continue;
        }
        if(scrollOnly) continue;
        const item = readItem(items, index);
        if(record.item !== item) {
          if(record.item && props.animate) {
            previousTops.set(record.item.id, rowPosition(record.element, record.top));
          }
          rendered.delete(index);
          stale.push([index, record]);
        }
      }

      // Phase 2: mount or reposition visible indices.
      for(let index = start; index < end; index++) {
        visible?.add(index);
        const existing = rendered.get(index);
        if(existing && scrollOnly) continue;
        const top = getItemTop(index);
        if(existing) {
          if(existing.top !== top) {
            existing.element.style.top = `${top}px`;
            existing.top = top;
          }
          activeElements.add(existing.element);
          continue;
        }
        const item = readItem(items, index);
        const element = props.ListItem({idx: index, item, top});
        if(!element) {
          continue;
        }
        element.style.top = `${top}px`;
        rendered.set(index, {element, item, top});
        activeElements.add(element);
        if(element.parentElement !== list) {
          mounts.push(element);
        }
        if(item && previousTops.has(item.id)) {
          moveRow(element, previousTops.get(item.id), top);
        }
      }

      if(mounts.length) list.append(...mounts);

      // Phase 3: remove & destroy only elements that are no longer active anywhere.
      for(const [index, record] of stale) {
        if(!activeElements.has(record.element)) {
          destroyRecord(index, record);
        }
      }

      const nextHeight = getHeight(count);
      if(nextHeight !== lastListHeight) {
        list.style.height = `${nextHeight}px`;
        lastListHeight = nextHeight;
      }
      if(props.onVisibleItemsChange) {
        props.onVisibleItemsChange(visible);
      }
    } finally {
      reconciling = false;
      if(needsReconcile && !disposed) {
        needsReconcile = false;
        reconcile();
      }
    }
  };
  const updateViewport = () => {
    scrollTop = scrollableHost.scrollTop;
    const nextHeight = scrollableHost.clientHeight;
    const resized = nextHeight !== hostHeight;
    hostHeight = nextHeight;
    return resized;
  };
  const onScroll = () => {
    if(scrollRaf || disposed) {
      return;
    }
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      const resized = updateViewport();
      reconcile(!resized);
    });
  };
  const onScaleChange = () => {
    if(disposed) {
      return;
    }
    scale = getInterfaceScaleFactor();
    itemHeight = getScaledHeight(baseItemHeight);
    reconcile();
  };
  let resizeObserver;
  if(scrollableHost && typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => {
      if(disposed) {
        return;
      }
      if(updateViewport()) reconcile();
    });
    resizeObserver.observe(scrollableHost);
  }
  scrollableHost?.addEventListener('scroll', onScroll, {passive: true});
  if(typeof window !== 'undefined') {
    window.addEventListener(INTERFACE_SCALE_CHANGE_EVENT, onScaleChange);
  }
  reconcile();
  list.refresh = () => reconcile();
  list.destroy = () => {
    if(disposed) {
      return;
    }
    disposed = true;
    if(scrollRaf) {
      cancelAnimationFrame(scrollRaf);
      scrollRaf = 0;
    }
    resizeObserver?.disconnect();
    resizeObserver = undefined;
    scrollableHost?.removeEventListener('scroll', onScroll);
    if(typeof window !== 'undefined') {
      window.removeEventListener(INTERFACE_SCALE_CHANGE_EVENT, onScaleChange);
    }
    for(const [index, record] of rendered.entries()) {
      rendered.delete(index);
      destroyRecord(index, record);
    }
  };
  return list;
}
