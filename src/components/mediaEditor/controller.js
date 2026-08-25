import {moveMediaStateHistory} from '@components/mediaEditor/history';

export const MEDIA_EDITOR_MOBILE_MAX_WIDTH = 800;

export const mediaEditorTabs = Object.freeze([
  Object.freeze({icon: 'equalizer', key: 'adjustments'}),
  Object.freeze({icon: 'crop', key: 'crop'}),
  Object.freeze({icon: 'text', key: 'text'}),
  Object.freeze({icon: 'brush', key: 'brush'}),
  Object.freeze({icon: 'smile', key: 'stickers'})
]);

export const mediaEditorTabsOrder = Object.freeze(mediaEditorTabs.map(tab => tab.key));

export function deriveMediaEditorLayout(width, direction = 'ltr') {
  const isMobile = width <= MEDIA_EDITOR_MOBILE_MAX_WIDTH;
  return {
    direction: direction === 'rtl' ? 'rtl' : 'ltr',
    finishPlacement: isMobile ? 'topbar' : 'floating',
    mode: isMobile ? 'phone' : 'tablet',
    toolbarPlacement: isMobile ? 'drawer' : 'side'
  };
}

export function isMediaEditorEditableTarget(target) {
  const tagName = target?.tagName?.toLowerCase();
  return target?.isContentEditable || tagName === 'input' || tagName === 'textarea' || tagName === 'select';
}

function isPrimaryModifier(event) {
  return (event.ctrlKey || event.metaKey) && !event.altKey;
}

export function createMediaEditorController(options) {
  const listeners = new Set();
  const cleanups = [];
  let disposed = false;
  let finishing = false;
  let layout = deriveMediaEditorLayout(options.viewportWidth ?? 1024, options.direction);

  const canFinish = () => typeof options.canFinish === 'function' ? options.canFinish() : !!options.canFinish;
  const getState = () => ({
    canFinish: canFinish(),
    canRedo: !!options.mediaState.redoHistory.length,
    canUndo: !!options.mediaState.history.length,
    currentTab: options.editorState.currentTab,
    finishing,
    layout
  });
  const notify = () => {
    if(disposed) return;
    const state = getState();
    listeners.forEach(listener => listener(state));
  };
  const moveHistory = (historyKey, otherHistoryKey) => {
    if(disposed || !moveMediaStateHistory(options.mediaState, historyKey, otherHistoryKey)) return false;
    options.editorState.selectedResizableLayer = undefined;
    options.onHistoryMove?.();
    notify();
    return true;
  };

  const controller = {
    getState,
    subscribe(listener) {
      if(disposed) return () => {};
      listeners.add(listener);
      listener(getState());
      return () => listeners.delete(listener);
    },
    refresh: notify,
    selectTab(key) {
      if(disposed || !mediaEditorTabsOrder.includes(key) || options.editorState.currentTab === key) return false;
      options.editorState.currentTab = key;
      options.onTabChange?.(key);
      notify();
      return true;
    },
    selectAdjacentTab(offset) {
      const index = mediaEditorTabsOrder.indexOf(options.editorState.currentTab);
      const nextIndex = Math.min(mediaEditorTabsOrder.length - 1, Math.max(0, index + offset));
      return controller.selectTab(mediaEditorTabsOrder[nextIndex]);
    },
    undo() {
      return moveHistory('history', 'redoHistory');
    },
    redo() {
      return moveHistory('redoHistory', 'history');
    },
    cancel() {
      if(disposed) return false;
      options.onCancel();
      return true;
    },
    async done() {
      if(disposed || finishing || !canFinish()) return false;
      finishing = true;
      notify();
      try {
        await options.onDone();
        return true;
      } finally {
        if(!disposed) {
          finishing = false;
          notify();
        }
      }
    },
    setViewport(width) {
      if(disposed) return;
      layout = deriveMediaEditorLayout(width, layout.direction);
      notify();
    },
    setDirection(direction) {
      if(disposed) return;
      layout = deriveMediaEditorLayout(
        layout.mode === 'phone' ? MEDIA_EDITOR_MOBILE_MAX_WIDTH : MEDIA_EDITOR_MOBILE_MAX_WIDTH + 1,
        direction
      );
      notify();
    },
    handleTabKey(event) {
      if(disposed) return false;
      let key;
      if(event.key === 'Home') key = mediaEditorTabsOrder[0];
      else if(event.key === 'End') key = mediaEditorTabsOrder.at(-1);
      else if(event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        const visualOffset = event.key === 'ArrowRight' ? 1 : -1;
        const directionOffset = layout.direction === 'rtl' ? -visualOffset : visualOffset;
        controller.selectAdjacentTab(directionOffset);
      } else return false;

      if(key) controller.selectTab(key);
      event.preventDefault?.();
      return true;
    },
    handleKeydown(event) {
      if(disposed || event.defaultPrevented || isMediaEditorEditableTarget(event.target)) return false;

      const key = event.key?.toLowerCase();
      let handled = false;
      if(isPrimaryModifier(event) && key === 'z') handled = event.shiftKey ? controller.redo() : controller.undo();
      else if(isPrimaryModifier(event) && key === 'y') handled = controller.redo();
      else if(!event.ctrlKey && !event.metaKey && !event.altKey && key === 'escape') handled = controller.cancel();
      else if(!event.ctrlKey && !event.metaKey && !event.altKey && (key === 'enter' || key === 'return')) {
        handled = canFinish() && !finishing;
        if(handled) void controller.done();
      }

      if(handled) event.preventDefault?.();
      return handled;
    },
    start({keyboardTarget, viewportTarget} = {}) {
      if(disposed) return;
      if(keyboardTarget) {
        const listener = event => controller.handleKeydown(event);
        keyboardTarget.addEventListener('keydown', listener);
        cleanups.push(() => keyboardTarget.removeEventListener('keydown', listener));
      }
      if(viewportTarget) {
        const listener = () => controller.setViewport(viewportTarget.innerWidth);
        listener();
        viewportTarget.addEventListener('resize', listener);
        cleanups.push(() => viewportTarget.removeEventListener('resize', listener));
      }
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      cleanups.splice(0).forEach(cleanup => cleanup());
      listeners.clear();
    }
  };

  return controller;
}
