export const DEFAULT_AI_EDITOR_BUTTON_HEIGHT = 72;

export function createAiEditorButtonController(options) {
  const listeners = new Set();
  let disposed = false;
  let unobserve;
  let state = {
    container: undefined,
    containerHeight: 0,
    forceHidden: !!options.forceHidden,
    shouldShowFromHeight: options.shouldShowFromHeight ?? DEFAULT_AI_EDITOR_BUTTON_HEIGHT,
    visible: false
  };

  function snapshot() {
    return {...state};
  }

  function notify() {
    if(disposed)
      return;
    const next = snapshot();
    listeners.forEach((listener) => listener(next));
  }

  function updateVisibility(patch = {}) {
    const next = {...state, ...patch};
    next.visible = !!next.container &&
      next.containerHeight >= next.shouldShowFromHeight &&
      !next.forceHidden;
    state = next;
    notify();
  }

  function setContainer(container) {
    if(disposed || container === state.container)
      return;
    unobserve?.();
    unobserve = undefined;
    updateVisibility({container, containerHeight: 0});
    if(container) {
      unobserve = options.observeResize(container, (entry) => {
        updateVisibility({containerHeight: entry.contentRect.height});
      });
    }
  }

  const controller = {
    dispose() {
      if(disposed)
        return;
      disposed = true;
      unobserve?.();
      unobserve = undefined;
      listeners.clear();
    },
    getSnapshot: snapshot,
    open() {
      if(disposed)
        return;
      return options.openComposerAiEditor({
        instance: options.instance,
        inputField: options.inputField,
        onApply: options.onApply,
        canSend: options.canSend
      });
    },
    setContainer,
    setVisibility({forceHidden = state.forceHidden, shouldShowFromHeight = state.shouldShowFromHeight}) {
      if(disposed)
        return;
      updateVisibility({forceHidden: !!forceHidden, shouldShowFromHeight});
    },
    subscribe(listener) {
      if(disposed)
        return () => {};
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    }
  };

  setContainer(options.container);
  return controller;
}
