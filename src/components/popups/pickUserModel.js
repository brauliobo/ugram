const NAVIGATION_KEYS = new Set([
  'ArrowDown',
  'ArrowUp',
  'End',
  'Home',
  'PageDown',
  'PageUp'
]);

export function normalizePickUserMultiSelect(value) {
  if(typeof value === 'boolean') return value ? 'enabled' : 'disabled';
  return value || 'disabled';
}

export function movePickUserSelection(current, key, length, pageSize = 8) {
  if(!length) return -1;
  if(key === 'Home') return 0;
  if(key === 'End') return length - 1;
  const delta = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 :
    key === 'PageDown' ? pageSize : key === 'PageUp' ? -pageSize : 0;
  if(!delta) return current;
  if(current < 0) return delta > 0 ? 0 : length - 1;
  return Math.max(0, Math.min(length - 1, current + delta));
}

export function isPickUserNavigationKey(key) {
  return NAVIGATION_KEYS.has(key);
}
