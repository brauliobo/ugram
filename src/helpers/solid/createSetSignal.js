import { createSignal } from 'solid-js';
export const createSetSignal = (initialValue = new Set()) => createSignal(initialValue, {
    equals: (prev, next) => prev.size === next.size && [...prev].every(id => next.has(id))
});
