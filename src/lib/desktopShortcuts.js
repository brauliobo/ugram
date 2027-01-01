import {getAppSidebarLeft} from '@components/sidebarLeft/getAppSidebarLeft';
import {tabRegistry} from '@components/solidJsTabs/tabRegistry';
import {bindActiveWindowListener} from '@helpers/appWindow';
import overlayCounter from '@helpers/overlayCounter';
import {foldersSource} from '@stores/folders';
import {FOLDER_ID_ALL} from '@backend/constants';

export const DESKTOP_SHORTCUTS_SYMBOL = Symbol.for('ugram.desktopShortcuts.v1');

export const DESKTOP_SHORTCUT_ACTIONS = Object.freeze({
  OPEN_SEARCH: 'open_search',
  SEARCH_IN_CHAT: 'search_in_chat',
  QUICK_SWITCHER: 'quick_switcher',
  SAVED_MESSAGES: 'saved_messages',
  OPEN_SETTINGS: 'open_settings',
  OPEN_CONTACTS: 'open_contacts',
  CLOSE_ACTIVE: 'close_active',
  NAVIGATE_CHAT: 'navigate_chat',
  NAVIGATE_FOLDER: 'navigate_folder',
  SWITCH_FOLDER: 'switch_folder',
  SWITCH_LAST_FOLDER: 'switch_last_folder',
  SHOW_ALL_CHATS: 'show_all_chats',
  OPEN_SHORTCUTS: 'open_shortcuts'
});

/**
 * Canonical single-source-of-truth registry of desktop shortcuts.
 * Consumed by `keyboardShortcutsModel.js` so the Keyboard Shortcuts legend
 * stays permanently in sync with runtime shortcut bindings.
 */
export const DESKTOP_SHORTCUT_DEFINITIONS = Object.freeze([
  {
    id: 'next-chat',
    section: 'chat',
    action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT,
    label: 'KeyboardShortcuts.Action.NextChat',
    combos: [['alt', 'down'], ['ctrl', 'Tab'], ['ctrl', 'PageDown']]
  },
  {
    id: 'previous-chat',
    section: 'chat',
    action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT,
    label: 'KeyboardShortcuts.Action.PreviousChat',
    combos: [['alt', 'up'], ['ctrl', 'shift', 'Tab'], ['ctrl', 'PageUp']]
  },
  {
    id: 'search-in-chat',
    section: 'chat',
    action: DESKTOP_SHORTCUT_ACTIONS.SEARCH_IN_CHAT,
    label: 'Search in Current Chat',
    combos: [['ctrl', 'F']]
  },
  {
    id: 'close-active',
    section: 'chat',
    action: DESKTOP_SHORTCUT_ACTIONS.CLOSE_ACTIVE,
    label: 'Close Active Chat or Overlay',
    combos: [['ctrl', 'W']]
  },
  {
    id: 'open-search',
    section: 'navigation',
    action: DESKTOP_SHORTCUT_ACTIONS.OPEN_SEARCH,
    label: 'KeyboardShortcuts.Action.OpenSearch',
    hint: 'outside inputs',
    combos: [['space']]
  },
  {
    id: 'quick-switcher',
    section: 'navigation',
    action: DESKTOP_SHORTCUT_ACTIONS.QUICK_SWITCHER,
    label: 'Quick Switcher',
    combos: [['ctrl', 'K'], ['ctrl', 'P']]
  },
  {
    id: 'saved-messages',
    section: 'navigation',
    action: DESKTOP_SHORTCUT_ACTIONS.SAVED_MESSAGES,
    label: 'KeyboardShortcuts.Action.SavedMessages',
    combos: [['ctrl', '0']]
  },
  {
    id: 'open-settings',
    section: 'navigation',
    action: DESKTOP_SHORTCUT_ACTIONS.OPEN_SETTINGS,
    label: 'Open Settings',
    combos: [['ctrl', ',']]
  },
  {
    id: 'open-contacts',
    section: 'navigation',
    action: DESKTOP_SHORTCUT_ACTIONS.OPEN_CONTACTS,
    label: 'Open Contacts',
    combos: [['ctrl', 'J']]
  },
  {
    id: 'next-folder',
    section: 'navigation',
    action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_FOLDER,
    label: 'Next Folder',
    combos: [['ctrl', 'shift', 'down']]
  },
  {
    id: 'previous-folder',
    section: 'navigation',
    action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_FOLDER,
    label: 'Previous Folder',
    combos: [['ctrl', 'shift', 'up']]
  },
  {
    id: 'switch-folder',
    section: 'navigation',
    action: DESKTOP_SHORTCUT_ACTIONS.SWITCH_FOLDER,
    label: 'Switch Folder (1–8)',
    combos: [['alt', '1..8']]
  },
  {
    id: 'switch-last-folder',
    section: 'navigation',
    action: DESKTOP_SHORTCUT_ACTIONS.SWITCH_LAST_FOLDER,
    label: 'Switch to Last Folder',
    combos: [['alt', '9']]
  },
  {
    id: 'all-chats',
    section: 'navigation',
    action: DESKTOP_SHORTCUT_ACTIONS.SHOW_ALL_CHATS,
    label: 'All Chats',
    combos: [['ctrl', 'shift', 'N'], ['ctrl', 'alt', 'Home']]
  },
  {
    id: 'keyboard-shortcuts',
    section: 'navigation',
    action: DESKTOP_SHORTCUT_ACTIONS.OPEN_SHORTCUTS,
    label: 'Keyboard Shortcuts',
    hint: 'outside inputs',
    combos: [['?']]
  }
]);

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

const INTERACTIVE_TARGET_SELECTOR = 'button, a[href], [role="button"], [role="checkbox"], [role="switch"], [role="radio"], [role="tab"], input, select, textarea, summary, video, audio';

const INTERACTIVE_TAGS = new Set([
  'BUTTON',
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'SUMMARY',
  'VIDEO',
  'AUDIO'
]);

const INTERACTIVE_ROLES = new Set([
  'button',
  'checkbox',
  'switch',
  'radio',
  'tab'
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

export function isInteractiveTarget(target) {
  if(!target || typeof target !== 'object') {
    return false;
  }
  const tagName = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
  if(INTERACTIVE_TAGS.has(tagName)) {
    return true;
  }
  if(tagName === 'A') {
    const hasHref = typeof target.hasAttribute === 'function' ?
      target.hasAttribute('href') :
      Boolean(target.href);
    if(hasHref) {
      return true;
    }
  }
  const role = typeof target.getAttribute === 'function' ?
    target.getAttribute('role') :
    target.role;
  if(typeof role === 'string' && INTERACTIVE_ROLES.has(role.toLowerCase())) {
    return true;
  }
  if(typeof target.closest === 'function') {
    return !!target.closest(INTERACTIVE_TARGET_SELECTOR);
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
  const interactive = context.isInteractive !== undefined ? context.isInteractive : isInteractiveTarget(event.target);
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

  // Ctrl/Cmd+W: Close active overlay or active chat (tdesktop Command::Close)
  if(hasPrimaryModifier && !event.altKey && !event.shiftKey &&
    (code === 'KeyW' || lowerKey === 'w')) {
    return {action: DESKTOP_SHORTCUT_ACTIONS.CLOSE_ACTIVE};
  }

  if(isOverlayActive) {
    return null;
  }

  // Space outside editable inputs, interactive controls, and overlays: Open global search
  if(!hasPrimaryModifier && !event.altKey && !event.shiftKey &&
    (code === 'Space' || key === ' ' || key === 'Spacebar')) {
    if(editable || interactive) {
      return null;
    }
    return {action: DESKTOP_SHORTCUT_ACTIONS.OPEN_SEARCH};
  }

  // Ctrl/Cmd+F: Search in current open chat (or global search when no chat is open)
  if(hasPrimaryModifier && !event.altKey && !event.shiftKey &&
    (code === 'KeyF' || lowerKey === 'f')) {
    return {action: DESKTOP_SHORTCUT_ACTIONS.SEARCH_IN_CHAT};
  }

  // Ctrl/Cmd+0: Open Saved Messages (tdesktop Command::ChatSelf)
  if(hasPrimaryModifier && !event.altKey && !event.shiftKey &&
    (code === 'Digit0' || key === '0')) {
    return {action: DESKTOP_SHORTCUT_ACTIONS.SAVED_MESSAGES};
  }

  // Ctrl/Cmd+,: Open Settings (tdesktop ShowSettings)
  if(hasPrimaryModifier && !event.altKey && !event.shiftKey &&
    (code === 'Comma' || key === ',')) {
    return {action: DESKTOP_SHORTCUT_ACTIONS.OPEN_SETTINGS};
  }

  // Ctrl/Cmd+J: Open Contacts (tdesktop Command::ShowContacts)
  if(hasPrimaryModifier && !event.altKey && !event.shiftKey &&
    (code === 'KeyJ' || lowerKey === 'j')) {
    return {action: DESKTOP_SHORTCUT_ACTIONS.OPEN_CONTACTS};
  }

  // Ctrl+Tab / Ctrl+Shift+Tab: Next / Previous chat (tdesktop chat switcher)
  if(event.ctrlKey && !event.metaKey && !event.altKey &&
    (code === 'Tab' || key === 'Tab')) {
    return {
      action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT,
      direction: event.shiftKey ? 'prev' : 'next'
    };
  }

  // Ctrl/Cmd+PageDown / Ctrl/Cmd+PageUp: Next / Previous chat (tdesktop Command::ChatNext / ChatPrevious)
  if(hasPrimaryModifier && !event.altKey && !event.shiftKey &&
    (code === 'PageDown' || key === 'PageDown' || code === 'PageUp' || key === 'PageUp')) {
    return {
      action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT,
      direction: (code === 'PageDown' || key === 'PageDown') ? 'next' : 'prev'
    };
  }

  // Ctrl+Shift+ArrowDown / ArrowUp: Next / Previous folder (tdesktop Command::FolderNext / FolderPrevious)
  if(event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey &&
    (key === 'ArrowDown' || key === 'ArrowUp')) {
    return {
      action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_FOLDER,
      direction: key === 'ArrowDown' ? 'next' : 'prev'
    };
  }

  // Ctrl/Cmd+Shift+N or Ctrl/Cmd+Alt+Home: Jump to All Chats / first folder (tdesktop Command::ShowAllChats)
  if((hasPrimaryModifier && event.shiftKey && !event.altKey && (code === 'KeyN' || lowerKey === 'n')) ||
    (hasPrimaryModifier && event.altKey && !event.shiftKey && (code === 'Home' || key === 'Home'))) {
    return {action: DESKTOP_SHORTCUT_ACTIONS.SHOW_ALL_CHATS};
  }

  // Alt+1..8 / Alt+9 / Alt+ArrowUp/Down: Telegram folder switching & chat navigation
  // (avoids Ctrl+1..4 multimodal tab bindings)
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

export function navigateFolderByHotkey(direction, source = foldersSource) {
  const {folderItems = [], selectedFolderId, selectedFolderIndex, onClick} = source?.getSnapshot?.() || {};
  if(folderItems.length <= 1 || typeof onClick !== 'function') {
    return false;
  }
  let currentIndex = typeof selectedFolderIndex === 'number' && selectedFolderIndex >= 0 ?
    selectedFolderIndex :
    folderItems.findIndex((item) => item.id === selectedFolderId);
  if(currentIndex < 0) {
    currentIndex = 0;
  }
  const delta = direction === 'prev' ? -1 : 1;
  const targetIndex = (currentIndex + delta + folderItems.length) % folderItems.length;
  onClick(targetIndex);
  return true;
}

export function switchToAllChatsFolder(source = foldersSource) {
  const {folderItems = [], onClick} = source?.getSnapshot?.() || {};
  if(!folderItems.length || typeof onClick !== 'function') {
    return false;
  }
  const allIndex = folderItems.findIndex((item) => item.id === FOLDER_ID_ALL);
  onClick(allIndex >= 0 ? allIndex : 0);
  return true;
}

function defaultOpenQuickSwitcher() {
  void import('@components/popups/quickSwitcher').then(({openQuickSwitcherPopup}) => {
    openQuickSwitcherPopup();
  });
}

async function defaultOpenGlobalSearch() {
  const sidebar = await getAppSidebarLeft();
  if(!sidebar) {
    return;
  }
  if(typeof sidebar.openGlobalSearch === 'function') {
    sidebar.openGlobalSearch();
    return;
  }
  sidebar.initSearch?.().open?.();
}

async function defaultOpenSettings() {
  const sidebar = await getAppSidebarLeft();
  sidebar?.openSettingsTab?.();
}

async function defaultOpenContacts() {
  const sidebar = await getAppSidebarLeft();
  sidebar?.openContactsTab?.();
}

async function defaultOpenShortcuts() {
  const sidebar = await getAppSidebarLeft();
  if(!sidebar) {
    return;
  }
  const AppKeyboardShortcutsTab = tabRegistry.AppKeyboardShortcutsTab ||
    (await import('@components/solidJsTabs/tabs')).AppKeyboardShortcutsTab;
  if(!AppKeyboardShortcutsTab || sidebar.hasTab?.(AppKeyboardShortcutsTab)) {
    return;
  }
  sidebar.createTab(AppKeyboardShortcutsTab).open();
}

export function initDesktopShortcuts(options = {}) {
  const explicitTarget = options.target || null;
  const win = options.win || (typeof window !== 'undefined' ? window : undefined);
  const folders = options.foldersSource || foldersSource;
  const openSearch = options.onOpenSearch || defaultOpenGlobalSearch;
  const searchInChat = options.onSearchInChat || openSearch;
  const openQuickSwitcher = options.onOpenQuickSwitcher || defaultOpenQuickSwitcher;
  const openSavedMessages = options.onOpenSavedMessages;
  const openSettings = options.onOpenSettings || defaultOpenSettings;
  const openContacts = options.onOpenContacts || defaultOpenContacts;
  const closeActive = options.onCloseActive;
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

    switch(resolved.action) {
      case DESKTOP_SHORTCUT_ACTIONS.OPEN_SEARCH:
        event.preventDefault?.();
        event.stopPropagation?.();
        openSearch();
        return;

      case DESKTOP_SHORTCUT_ACTIONS.SEARCH_IN_CHAT:
        event.preventDefault?.();
        event.stopPropagation?.();
        searchInChat();
        return;

      case DESKTOP_SHORTCUT_ACTIONS.QUICK_SWITCHER:
        event.preventDefault?.();
        event.stopPropagation?.();
        openQuickSwitcher();
        return;

      case DESKTOP_SHORTCUT_ACTIONS.SAVED_MESSAGES:
        if(typeof openSavedMessages === 'function') {
          event.preventDefault?.();
          event.stopPropagation?.();
          openSavedMessages();
        }
        return;

      case DESKTOP_SHORTCUT_ACTIONS.OPEN_SETTINGS:
        event.preventDefault?.();
        event.stopPropagation?.();
        openSettings();
        return;

      case DESKTOP_SHORTCUT_ACTIONS.OPEN_CONTACTS:
        event.preventDefault?.();
        event.stopPropagation?.();
        openContacts();
        return;

      case DESKTOP_SHORTCUT_ACTIONS.CLOSE_ACTIVE:
        if(typeof closeActive === 'function' && closeActive()) {
          event.preventDefault?.();
          event.stopPropagation?.();
        }
        return;

      case DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT:
        if(typeof navigateChat === 'function') {
          event.preventDefault?.();
          event.stopPropagation?.();
          navigateChat(resolved.direction);
        }
        return;

      case DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_FOLDER:
        if(navigateFolderByHotkey(resolved.direction, folders)) {
          event.preventDefault?.();
          event.stopPropagation?.();
        }
        return;

      case DESKTOP_SHORTCUT_ACTIONS.SWITCH_FOLDER:
        if(switchFolderByHotkey(resolved.index, folders)) {
          event.preventDefault?.();
          event.stopPropagation?.();
        }
        return;

      case DESKTOP_SHORTCUT_ACTIONS.SWITCH_LAST_FOLDER:
        if(switchFolderByHotkey(-1, folders)) {
          event.preventDefault?.();
          event.stopPropagation?.();
        }
        return;

      case DESKTOP_SHORTCUT_ACTIONS.SHOW_ALL_CHATS:
        if(switchToAllChatsFolder(folders)) {
          event.preventDefault?.();
          event.stopPropagation?.();
        }
        return;

      case DESKTOP_SHORTCUT_ACTIONS.OPEN_SHORTCUTS:
        event.preventDefault?.();
        event.stopPropagation?.();
        openShortcuts();
        return;
    }
  };

  let detach;
  if(explicitTarget) {
    explicitTarget.addEventListener?.('keydown', onKeyDown, true);
    detach = () => explicitTarget.removeEventListener?.('keydown', onKeyDown, true);
  } else if(typeof window !== 'undefined') {
    detach = bindActiveWindowListener((w) => w, 'keydown', onKeyDown, true);
  }

  const handle = {
    dispose() {
      if(disposed) {
        return;
      }
      disposed = true;
      detach?.();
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
