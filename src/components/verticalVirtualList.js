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
  const getItemRenderKey = props.getItemRenderKey;

  list.className = props.class || '';
  if(props.ref) {
    props.ref(list);
  }

  const getItems = () => typeof props.list === 'function' ? props.list() : props.list || [];
  const getHeight = () => props.forceHostHeight ? scrollableHost?.clientHeight || 0 : getItems().length * itemHeight + (getItems().length ? props.extraPaddingBottom || 0 : 0);
  const removeRendered = (index, notify = true) => {
    const record = rendered.get(index);
    if(!record) {
      return;
    }
    rendered.delete(index);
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
      for(let index = start; index < end; index++) {
        visible.add(index);
        const item = items[index];
        const previous = rendered.get(index);
        const renderKey = getItemRenderKey?.({idx: index, item});
        if(previous && previous.item === item && previous.renderKey === renderKey) {
          previous.element.style.top = `${index * itemHeight}px`;
          continue;
        }
        removeRendered(index);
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
        list.append(element);
      }
      for(const index of rendered.keys()) {
        if(!visible.has(index)) {
          removeRendered(index);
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
  const onScroll = () => reconcile();
  scrollableHost?.addEventListener('scroll', onScroll, {passive: true});
  reconcile();
  list.refresh = reconcile;
  list.destroy = () => {
    if(disposed) {
      return;
    }
    disposed = true;
    scrollableHost?.removeEventListener('scroll', onScroll);
    for(const index of rendered.keys()) {
      removeRendered(index);
    }
  };
  return list;
}
