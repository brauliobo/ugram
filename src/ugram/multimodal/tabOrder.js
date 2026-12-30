import {MULTIMODAL_MODES} from '@/ugram/multimodal/constants';

export const MULTIMODAL_TAB_ORDER_STORAGE_KEY = 'ugram:multimodal:tabOrder:v1';
export const TAB_DRAG_THRESHOLD_PX = 5;
export const TAB_SETTLE_DURATION_MS = 160;

export function normalizeTabOrder(savedOrder, canonicalModes = MULTIMODAL_MODES) {
  const canonicalIds = canonicalModes.map((mode) => (typeof mode === 'string' ? mode : mode.id));
  const canonicalSet = new Set(canonicalIds);
  const result = [];
  const seen = new Set();

  if(Array.isArray(savedOrder)) {
    for(const rawId of savedOrder) {
      const id = String(rawId || '');
      if(canonicalSet.has(id) && !seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }
  }

  for(const id of canonicalIds) {
    if(!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }

  return result;
}

export function loadTabOrder(storage = typeof localStorage !== 'undefined' ? localStorage : null, canonicalModes = MULTIMODAL_MODES) {
  if(!storage || typeof storage.getItem !== 'function') {
    return normalizeTabOrder(null, canonicalModes);
  }
  try {
    const raw = storage.getItem(MULTIMODAL_TAB_ORDER_STORAGE_KEY);
    if(!raw) {
      return normalizeTabOrder(null, canonicalModes);
    }
    return normalizeTabOrder(JSON.parse(raw), canonicalModes);
  } catch(_err) {
    return normalizeTabOrder(null, canonicalModes);
  }
}

export function saveTabOrder(order, storage = typeof localStorage !== 'undefined' ? localStorage : null, canonicalModes = MULTIMODAL_MODES) {
  const normalized = normalizeTabOrder(order, canonicalModes);
  if(storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(MULTIMODAL_TAB_ORDER_STORAGE_KEY, JSON.stringify(normalized));
    } catch(_err) {
      // Ignore storage quota or private mode failures.
    }
  }
  return normalized;
}

export function reorderArray(items, fromIndex, toIndex) {
  const list = Array.isArray(items) ? items.slice() : [];
  if(
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return list;
  }
  const [moved] = list.splice(fromIndex, 1);
  list.splice(toIndex, 0, moved);
  return list;
}

export function computeDragTabLayout({rects, gap = 0, fromIndex, deltaX = 0}) {
  const offsetsById = {};
  if(!Array.isArray(rects) || !rects.length || fromIndex < 0 || fromIndex >= rects.length) {
    return {clampedDeltaX: 0, targetIndex: Math.max(0, fromIndex), settleDeltaX: 0, offsetsById};
  }

  for(const rect of rects) {
    offsetsById[rect.id] = 0;
  }

  const dragged = rects[fromIndex];
  const firstRect = rects[0];
  const lastRect = rects[rects.length - 1];
  const minDeltaX = firstRect.left - dragged.left;
  const maxDeltaX = (lastRect.left + lastRect.width) - (dragged.left + dragged.width);
  const clampedDeltaX = Math.max(minDeltaX, Math.min(maxDeltaX, deltaX));
  const dragLeft = dragged.left + clampedDeltaX;
  const dragRight = dragLeft + dragged.width;
  const step = dragged.width + gap;

  let targetIndex = fromIndex;
  if(clampedDeltaX > 0) {
    for(let i = fromIndex + 1; i < rects.length; ++i) {
      const mid = rects[i].left + rects[i].width / 2;
      if(dragRight > mid) {
        targetIndex = i;
      } else {
        break;
      }
    }
    for(let i = fromIndex + 1; i <= targetIndex; ++i) {
      offsetsById[rects[i].id] = -step;
    }
  } else if(clampedDeltaX < 0) {
    for(let i = fromIndex - 1; i >= 0; --i) {
      const mid = rects[i].left + rects[i].width / 2;
      if(dragLeft < mid) {
        targetIndex = i;
      } else {
        break;
      }
    }
    for(let i = targetIndex; i < fromIndex; ++i) {
      offsetsById[rects[i].id] = step;
    }
  }

  let settleDeltaX = 0;
  if(targetIndex > fromIndex) {
    for(let i = fromIndex + 1; i <= targetIndex; ++i) {
      settleDeltaX += rects[i].width + gap;
    }
  } else if(targetIndex < fromIndex) {
    settleDeltaX = rects[targetIndex].left - dragged.left;
  }

  return {
    clampedDeltaX,
    targetIndex,
    settleDeltaX,
    offsetsById
  };
}
