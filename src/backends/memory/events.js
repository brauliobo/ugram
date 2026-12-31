export function createMemoryEvents() {
  const listeners = new Map();

  function addEventListener(eventName, listener) {
    let set = listeners.get(eventName);
    if(!set) {
      set = new Set();
      listeners.set(eventName, set);
    }
    set.add(listener);
  }

  function removeEventListener(eventName, listener) {
    const set = listeners.get(eventName);
    if(!set) return;
    set.delete(listener);
    if(!set.size) listeners.delete(eventName);
  }

  function on(eventName, listener) {
    addEventListener(eventName, listener);
    return () => removeEventListener(eventName, listener);
  }

  function dispatch(eventName, payload) {
    const set = listeners.get(eventName);
    if(!set) return;
    for(const listener of [...set]) {
      listener(payload);
    }
  }

  return Object.freeze({
    on,
    addEventListener,
    removeEventListener,
    dispatch
  });
}
