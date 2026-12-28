function getItemHeight(value) {
  const height = Number(value);
  return Number.isFinite(height) && height > 0 ? height : 64;
}

export default function VerticalVirtualList(props = {}) {
  const list = document.createElement('ul');
  const itemHeight = getItemHeight(props.itemHeight);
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
  const getHeight = () => props.forceHostHeight ? scrollableHost?.clientHeight || 0 : getItems().length * itemHeight + (getItems().length ? props.extraPaddingBottom || 0 : 0);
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
      const items = getItems();
      const scrollTop = scrollableHost?.scrollTop || 0;
      const hostHeight = scrollableHost?.clientHeight || 0;
      const padding = props.thresholdPadding ?? itemHeight * 4;
      const start = Math.max(0, Math.floor(scrollTop / itemHeight) - Math.ceil(padding / itemHeight));
      const end = Math.min(items.length, Math.ceil((scrollTop + hostHeight) / itemHeight) + Math.ceil(padding / itemHeight));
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
        const existing = rendered.get(index);
        if(existing) {
          existing.element.style.top = `${index * itemHeight}px`;
          activeElements.add(existing.element);
          continue;
        }
        const renderKey = getItemRenderKey?.({idx: index, item});
        const element = props.ListItem({
          idx: index,
          item,
          top: index * itemHeight,
          animating: !!props.animate
        });
        if(!element) {
          continue;
        }
        element.style.top = `${index * itemHeight}px`;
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

      list.style.height = `${getHeight()}px`;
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
  scrollableHost?.addEventListener('scroll', onScroll, {passive: true});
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
    for(const [index, record] of rendered.entries()) {
      rendered.delete(index);
      destroyRecord(index, record);
    }
  };
  return list;
}
