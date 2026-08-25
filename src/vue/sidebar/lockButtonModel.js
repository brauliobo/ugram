export function createLockButtonController(options) {
  const listeners = new Set();
  let disposed = false;
  let loadGeneration = 0;
  let state = {
    enabled: !!options.initialEnabled,
    locking: false
  };

  const notify = () => {
    if(disposed) return;
    listeners.forEach((listener) => listener(state));
  };

  const setEnabled = (enabled) => {
    state = {...state, enabled: !!enabled};
    notify();
  };

  const unsubscribe = options.subscribeEnabled(setEnabled);

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    async load() {
      const generation = ++loadGeneration;
      const enabled = await options.getEnabled();
      if(disposed || generation !== loadGeneration) return;
      setEnabled(enabled);
    },
    async lock(icon) {
      if(disposed || state.locking || !state.enabled) return false;
      state = {...state, locking: true};
      notify();
      try {
        await options.lock(icon);
        return true;
      } finally {
        if(!disposed) {
          state = {...state, locking: false};
          notify();
        }
      }
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      ++loadGeneration;
      unsubscribe();
      listeners.clear();
    }
  };
}
