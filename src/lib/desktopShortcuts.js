import {getAppSidebarLeft} from '@components/sidebarLeft/getAppSidebarLeft';
import {tabRegistry} from '@components/solidJsTabs/tabRegistry';
import overlayCounter from '@helpers/overlayCounter';
import {foldersSource} from '@stores/folders';

export const DESKTOP_SHORTCUTS_SYMBOL = Symbol.for('ugram.desktopShortcuts.v1');

export const DESKTOP_SHORTCUT_ACTIONS = Object.freeze({
  QUICK_SWITCHER: 'quick_switcher',
  SWITCH_FOLDER: 'switch_folder',
  SWITCH_LAST_FOLDER: 'switch_last_folder',
  NAVIGATE_CHAT: 'navigate_chat',
  OPEN_SHORTCUTS: 'open_shortcuts'
});

const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'range',
  'color',
  'file'
]);

export function isEditableTarget(target) {
  if(!target || typeof target !== 'object') {
    return false;
  }
  const tagName = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
  if(tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  if(tagName === 'INPUT') {
    const type = typeof target.type === 'string' ? target.type.toLowerCase() : 'text';
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  if(target.isContentEditable) {
    return true;
  }
  if(typeof target.closest === 'function') {
    return !!target.closest('[contenteditable="true"], [contenteditable=""], input, textarea, select');
  }
  return false;
}

export function hasNonCollapsedSelection(win = typeof window !== 'undefined' ? window : undefined) {
  try {
    const selection = win?.getSelection?.();
    if(selection && !selection.isCollapsed) {
      return true;
    }
  } catch{
    // Ignore selection access failures in restricted environments.
  }
  return false;
}

function hasInputTextSelection(target) {
  if(!target || typeof target.selectionStart !== 'number' || typeof target.selectionEnd !== 'number') {
    return false;
  }
  return target.selectionEnd > target.selectionStart;
}

function getDigitFromEvent(event) {
  if(typeof event.code === 'string' && /^Digit[1-9]$/.test(event.code)) {
    return Number(event.code.slice(5));
  }
  if(typeof event.key === 'string' && /^[1-9]$/.test(event.key)) {
    return Number(event.key);
  }
  return 0;
}

export function resolveDesktopShortcut(event, context = {}) {
  if(!event || event.defaultPrevented) {
    return null;
  }
  if(event.isComposing) {
    return null;
  }

  const key = typeof event.key === 'string' ? event.key : '';
  const lowerKey = key.toLowerCase();
  const code = typeof event.code === 'string' ? event.code : '';
  const hasPrimaryModifier = !!(event.ctrlKey || event.metaKey);
  const editable = context.isEditable !== undefined ? context.isEditable : isEditableTarget(event.target);
  const hasSelection = context.hasSelection !== undefined ?
    context.hasSelection :
    (hasInputTextSelection(event.target) || hasNonCollapsedSelection(context.win));
  const isOverlayActive = context.isOverlayActive !== undefined ?
    context.isOverlayActive :
    !!overlayCounter.isOverlayActive;

  // Ctrl/Cmd+K or Ctrl/Cmd+P: Quick Switcher (unless formatting selected text in an editable field)
  if(hasPrimaryModifier && !event.altKey && !event.shiftKey &&
    (code === 'KeyK' || lowerKey === 'k' || code === 'KeyP' || lowerKey === 'p')) {
    if(editable && hasSelection) {
      return null;
    }
    return {action: DESKTOP_SHORTCUT_ACTIONS.QUICK_SWITCHER};
  }

  if(isOverlayActive) {
    return null;
  }

  // Alt+1..8 / Alt+9: Telegram folder switching (avoids Ctrl+1..4 multimodal tab bindings)
  if(event.altKey && !hasPrimaryModifier && !event.shiftKey) {
    const digit = getDigitFromEvent(event);
    if(digit >= 1 && digit <= 8) {
      return {
        action: DESKTOP_SHORTCUT_ACTIONS.SWITCH_FOLDER,
        index: digit - 1
      };
    }
    if(digit === 9) {
      return {action: DESKTOP_SHORTCUT_ACTIONS.SWITCH_LAST_FOLDER};
    }
    if(key === 'ArrowUp' || key === 'ArrowDown') {
      return {
        action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT,
        direction: key === 'ArrowDown' ? 'next' : 'prev'
      };
    }
  }

  // '?' outside editable inputs opens the Keyboard Shortcuts legend
  if(!hasPrimaryModifier && !event.altKey && !editable && key === '?') {
    return {action: DESKTOP_SHORTCUT_ACTIONS.OPEN_SHORTCUTS};
  }

  return null;
}

export function switchFolderByHotkey(index, source = foldersSource) {
  const {folderItems = [], onClick} = source?.getSnapshot?.() || {};
  if(!folderItems.length || typeof onClick !== 'function') {
    return false;
  }
  const targetIndex = index === -1 ? folderItems.length - 1 : index;
  if(targetIndex < 0 || targetIndex >= folderItems.length) {
    return false;
  }
  onClick(targetIndex);
  return true;
}

function defaultOpenQuickSwitcher() {
  void import('@components/popups/quickSwitcher').then(({openQuickSwitcherPopup}) => {
    openQuickSwitcherPopup();
  });
}

function defaultOpenShortcuts() {
  const sidebar = getAppSidebarLeft();
  const AppKeyboardShortcutsTab = tabRegistry.AppKeyboardShortcutsTab;
  if(!sidebar || !AppKeyboardShortcutsTab || sidebar.hasTab?.(AppKeyboardShortcutsTab)) {
    return;
  }
  sidebar.createTab(AppKeyboardShortcutsTab).open();
}

export function initDesktopShortcuts(options = {}) {
  const target = options.target || (typeof window !== 'undefined' ? window : null);
  const win = options.win || (typeof window !== 'undefined' ? window : undefined);
  const folders = options.foldersSource || foldersSource;
  const openQuickSwitcher = options.onOpenQuickSwitcher || defaultOpenQuickSwitcher;
  const openShortcuts = options.onOpenShortcuts || defaultOpenShortcuts;
  const navigateChat = options.onNavigateChat;
  const getOverlayActive = options.isOverlayActive || (() => !!overlayCounter.isOverlayActive);

  // Clean up any previous HMR or duplicate instance on the default global slot
  if(!options.isolated && globalThis[DESKTOP_SHORTCUTS_SYMBOL]) {
    try {
      globalThis[DESKTOP_SHORTCUTS_SYMBOL].dispose();
    } catch{
      // Ignore cleanup errors from stale HMR modules.
    }
  }

  let disposed = false;

  const onKeyDown = (event) => {
    if(disposed) {
      return;
    }
    if(options.requireTrusted && !event.isTrusted) {
      return;
    }
    const resolved = resolveDesktopShortcut(event, {
      win,
      isOverlayActive: getOverlayActive()
    });
    if(!resolved) {
      return;
    }

    if(resolved.action === DESKTOP_SHORTCUT_ACTIONS.QUICK_SWITCHER) {
      event.preventDefault?.();
      event.stopPropagation?.();
      openQuickSwitcher();
      return;
    }

    if(resolved.action === DESKTOP_SHORTCUT_ACTIONS.SWITCH_FOLDER) {
      if(switchFolderByHotkey(resolved.index, folders)) {
        event.preventDefault?.();
        event.stopPropagation?.();
      }
      return;
    }

    if(resolved.action === DESKTOP_SHORTCUT_ACTIONS.SWITCH_LAST_FOLDER) {
      if(switchFolderByHotkey(-1, folders)) {
        event.preventDefault?.();
        event.stopPropagation?.();
      }
      return;
    }

    if(resolved.action === DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT) {
      if(typeof navigateChat === 'function') {
        event.preventDefault?.();
        event.stopPropagation?.();
        navigateChat(resolved.direction);
      }
      return;
    }

    if(resolved.action === DESKTOP_SHORTCUT_ACTIONS.OPEN_SHORTCUTS) {
      event.preventDefault?.();
      event.stopPropagation?.();
      openShortcuts();
    }
  };

  target?.addEventListener?.('keydown', onKeyDown, true);

  const handle = {
    dispose() {
      if(disposed) {
        return;
      }
      disposed = true;
      target?.removeEventListener?.('keydown', onKeyDown, true);
      if(!options.isolated && globalThis[DESKTOP_SHORTCUTS_SYMBOL] === handle) {
        delete globalThis[DESKTOP_SHORTCUTS_SYMBOL];
      }
    }
  };

  if(!options.isolated) {
    globalThis[DESKTOP_SHORTCUTS_SYMBOL] = handle;
  }

  return handle;
}
