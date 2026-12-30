import {getInterfaceScaleFactor, INTERFACE_SCALE_CHANGE_EVENT} from '@helpers/interfaceAppearance';

function getItemHeight(value) {
  const height = Number(value);
  return Number.isFinite(height) && height > 0 ? height : 64;
}

export default function VerticalVirtualList(props = {}) {
  const list = document.createElement('ul');
  const baseItemHeight = getItemHeight(props.itemHeight);
  const getScaledHeight = (base) => Math.round(base * getInterfaceScaleFactor());
  let itemHeight = getScaledHeight(baseItemHeight);
  const rendered = new Map();
  const scrollableHost = props.scrollableHost;
  let disposed = false;
  let reconciling = false;
  let needsReconcile = false;
  let scrollRaf = 0;
  const getItemRenderKey = props.getItemRenderKey;

  list.className = props.class || '';
  if(props.ref) {
    props.ref(list);
  }

  const getItems = () => typeof props.list === 'function' ? props.list() : props.list || [];
  const getFirstHeight = (items) => {
    if(!items.length || !props.getFirstItemHeight) {
      return itemHeight;
    }
    const custom = props.getFirstItemHeight(items[0]);
    return Number.isFinite(custom) && custom > 0 ? getScaledHeight(custom) : itemHeight;
  };
  const getItemTop = (index, firstHeight) => index === 0 ? 0 : firstHeight + (index - 1) * itemHeight;
  const getHeight = (items = getItems(), firstHeight = getFirstHeight(items)) => {
    if(props.forceHostHeight) {
      return scrollableHost?.clientHeight || 0;
    }
    if(!items.length) {
      return 0;
    }
    return firstHeight + (items.length - 1) * itemHeight + (props.extraPaddingBottom || 0);
  };
  const destroyRecord = (index, record, notify = true) => {
    record.element.destroy?.();
    record.element.remove();
    if(notify) {
      props.onItemUnmount?.(index, record.item, record.element);
    }
  };
  const reconcile = () => {
    if(disposed) {
      return;
    }
    if(reconciling) {
      needsReconcile = true;
      return;
    }
    reconciling = true;
    try {
      itemHeight = getScaledHeight(baseItemHeight);
      const items = getItems();
      const firstHeight = getFirstHeight(items);
      const heightDelta = itemHeight - firstHeight;
      const scrollTop = scrollableHost?.scrollTop || 0;
      const hostHeight = scrollableHost?.clientHeight || 0;
      const padding = props.thresholdPadding ?? itemHeight * 4;
      const effectiveScrollTop = Math.max(0, scrollTop + heightDelta);
      const start = scrollTop < firstHeight + padding ? 0 : Math.max(0, Math.floor(effectiveScrollTop / itemHeight) - Math.ceil(padding / itemHeight));
      const end = Math.min(items.length, Math.ceil((effectiveScrollTop + hostHeight) / itemHeight) + Math.ceil(padding / itemHeight));
      const visible = new Set();
      const stale = [];
      const activeElements = new Set();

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
        const item = items[index];
        const renderKey = getItemRenderKey?.({idx: index, item});
        if(record.item !== item || record.renderKey !== renderKey) {
          rendered.delete(index);
          stale.push([index, record]);
        }
      }

      // Phase 2: mount or reposition visible indices.
      for(let index = start; index < end; index++) {
        visible.add(index);
        const item = items[index];
        const top = getItemTop(index, firstHeight);
        const existing = rendered.get(index);
        if(existing) {
          existing.element.style.top = `${top}px`;
          activeElements.add(existing.element);
          continue;
        }
        const renderKey = getItemRenderKey?.({idx: index, item});
        const element = props.ListItem({
          idx: index,
          item,
          top,
          animating: !!props.animate
        });
        if(!element) {
          continue;
        }
        element.style.top = `${top}px`;
        rendered.set(index, {element, item, renderKey});
        activeElements.add(element);
        if(element.parentElement !== list) {
          list.append(element);
        }
      }

      // Phase 3: remove & destroy only elements that are no longer active anywhere.
      for(const [index, record] of stale) {
        if(!activeElements.has(record.element)) {
          destroyRecord(index, record);
        }
      }

      list.style.height = `${getHeight(items, firstHeight)}px`;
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
  const onScroll = () => {
    if(scrollRaf || disposed) {
      return;
    }
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      reconcile();
    });
  };
  const onScaleChange = () => {
    if(disposed) {
      return;
    }
    reconcile();
  };
  scrollableHost?.addEventListener('scroll', onScroll, {passive: true});
  if(typeof window !== 'undefined') {
    window.addEventListener(INTERFACE_SCALE_CHANGE_EVENT, onScaleChange);
  }
  reconcile();
  list.refresh = reconcile;
  list.destroy = () => {
    if(disposed) {
      return;
    }
    disposed = true;
    if(scrollRaf) {
      cancelAnimationFrame(scrollRaf);
      scrollRaf = 0;
    }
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
