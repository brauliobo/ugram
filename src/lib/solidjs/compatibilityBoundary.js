import {createEffect, createRoot, createSignal, getOwner, on, onCleanup} from 'solid-js';
import {unwrap} from 'solid-js/store';

export function createSolidCompatibilityRoot(callback) {
  return createRoot((dispose) => callback(dispose));
}

export function observeSolidCompatibility(source, callback, onCleanup) {
  return createRoot((dispose) => {
    onCleanup?.(dispose);
    createEffect(on(source, callback, {defer: true}));
    return dispose;
  });
}

export function createSolidCompatibilityAccessor(source) {
  const [value, setValue] = createSignal(source());
  createEffect(on(source, setValue));
  return value;
}

export function registerSolidCompatibilityCleanup(callback) {
  if(getOwner()) onCleanup(callback);
}

export function unwrapSolidCompatibility(value) {
  return unwrap(value);
}

export function getFirstElement(value) {
  const resolved = typeof value === 'function' ? value() : value;
  if(resolved instanceof Element) {
    return resolved;
  }
  if(Array.isArray(resolved)) {
    return resolved.map(getFirstElement).find(Boolean);
  }
  return resolved?.toArray?.().map(getFirstElement).find(Boolean);
}
