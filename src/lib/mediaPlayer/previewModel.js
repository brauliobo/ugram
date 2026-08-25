export function createPreviewModel(storyboard) {
  let state = {storyboard, time: 0, visible: false};
  let disposed = false;
  const listeners = new Set();
  const update = (patch) => {
    if(disposed) return;
    state = {...state, ...patch};
    listeners.forEach((listener) => listener(state));
  };
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    setTime: (time) => update({time}),
    setVisible: (visible) => update({visible}),
    dispose() {
      if(disposed) return;
      disposed = true;
      listeners.clear();
    }
  };
}
