export const mediaEditorColorSwatches = Object.freeze([
  '#ffffff',
  '#fe4438',
  '#ff8901',
  '#ffd60a',
  '#33c759',
  '#62e5e0',
  '#0a84ff',
  '#bd5cf3'
]);

const isColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const isStoredColor = value => value instanceof Array &&
  (value[0] === 1 || value[0] === 2) && isColor(value[1]) && isColor(value[2]);

export function createMediaEditorColorController({defaultColor, key, persistence}) {
  const listeners = new Set();
  const fallback = [mediaEditorColorSwatches.includes(defaultColor) ? 1 : 2, defaultColor, defaultColor];
  let stored = persistence.get(key, fallback, isStoredColor);

  const snapshot = () => ({
    custom: stored[2],
    isCustom: stored[0] === 2,
    previous: stored[1],
    value: stored[stored[0]]
  });
  const notify = () => listeners.forEach(listener => listener(snapshot()));
  const controller = {
    getState: snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    },
    set(color) {
      if(!isColor(color)) return false;
      stored = mediaEditorColorSwatches.includes(color) ? [1, color, color] : [2, stored[1], color];
      persistence.set(key, stored);
      notify();
      return true;
    },
    selectCustom() {
      stored = [2, stored[1], stored[2]];
      persistence.set(key, stored);
      notify();
    },
    dispose() {
      listeners.clear();
    }
  };
  return controller;
}
