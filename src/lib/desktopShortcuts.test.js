import {
  DESKTOP_SHORTCUT_ACTIONS,
  DESKTOP_SHORTCUT_DEFINITIONS,
  DESKTOP_SHORTCUTS_SYMBOL,
  initDesktopShortcuts,
  isEditableTarget,
  isInteractiveTarget,
  navigateFolderByHotkey,
  resolveDesktopShortcut,
  switchFolderByHotkey,
  switchToAllChatsFolder
} from '@lib/desktopShortcuts';

describe('desktopShortcuts', () => {
  afterEach(() => {
    globalThis[DESKTOP_SHORTCUTS_SYMBOL]?.dispose?.();
  });

  it('opens global search on bare Space only outside editable fields, interactive controls, and overlays', () => {
    expect(resolveDesktopShortcut({
      key: ' ',
      code: 'Space'
    }, {isEditable: false, isInteractive: false, isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.OPEN_SEARCH
    });

    // Rejects modified Space presses
    expect(resolveDesktopShortcut({
      key: ' ',
      code: 'Space',
      ctrlKey: true
    }, {isEditable: false, isInteractive: false, isOverlayActive: false})).toBeNull();
    expect(resolveDesktopShortcut({
      key: ' ',
      code: 'Space',
      shiftKey: true
    }, {isEditable: false, isInteractive: false, isOverlayActive: false})).toBeNull();
    expect(resolveDesktopShortcut({
      key: ' ',
      code: 'Space',
      altKey: true
    }, {isEditable: false, isInteractive: false, isOverlayActive: false})).toBeNull();
    expect(resolveDesktopShortcut({
      key: ' ',
      code: 'Space',
      metaKey: true
    }, {isEditable: false, isInteractive: false, isOverlayActive: false})).toBeNull();

    // Never hijacks typing in editable fields
    expect(resolveDesktopShortcut({
      key: ' ',
      code: 'Space'
    }, {isEditable: true, isInteractive: false, isOverlayActive: false})).toBeNull();

    // Never hijacks interactive controls
    expect(resolveDesktopShortcut({
      key: ' ',
      code: 'Space'
    }, {isEditable: false, isInteractive: true, isOverlayActive: false})).toBeNull();

    // Never hijacks Space play/pause in MediaViewer, Stories, or open Popups
    expect(resolveDesktopShortcut({
      key: ' ',
      code: 'Space'
    }, {isEditable: false, isInteractive: false, isOverlayActive: true})).toBeNull();
  });

  it('opens Quick Switcher on Ctrl+K and Ctrl+P except when selecting text in an editable field', () => {
    expect(resolveDesktopShortcut({
      key: 'k',
      code: 'KeyK',
      ctrlKey: true
    }, {isEditable: false, hasSelection: false, isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.QUICK_SWITCHER
    });

    expect(resolveDesktopShortcut({
      key: 'p',
      code: 'KeyP',
      metaKey: true
    }, {isEditable: true, hasSelection: false, isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.QUICK_SWITCHER
    });

    // Still toggles Quick Switcher when overlay is active
    expect(resolveDesktopShortcut({
      key: 'k',
      code: 'KeyK',
      ctrlKey: true
    }, {isEditable: false, hasSelection: false, isOverlayActive: true})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.QUICK_SWITCHER
    });

    // Preserves Ctrl+K link insertion when text is selected inside an editable input
    expect(resolveDesktopShortcut({
      key: 'k',
      code: 'KeyK',
      ctrlKey: true
    }, {isEditable: true, hasSelection: true, isOverlayActive: false})).toBeNull();
  });

  it('resolves tdesktop core shortcuts (Ctrl+F, Ctrl+0, Ctrl+,, Ctrl+J, Ctrl+W)', () => {
    expect(resolveDesktopShortcut({
      key: 'f',
      code: 'KeyF',
      ctrlKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.SEARCH_IN_CHAT
    });

    expect(resolveDesktopShortcut({
      key: '0',
      code: 'Digit0',
      metaKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.SAVED_MESSAGES
    });

    expect(resolveDesktopShortcut({
      key: ',',
      code: 'Comma',
      ctrlKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.OPEN_SETTINGS
    });

    expect(resolveDesktopShortcut({
      key: 'j',
      code: 'KeyJ',
      ctrlKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.OPEN_CONTACTS
    });

    // Ctrl+W resolves both with and without overlay so it can close either
    expect(resolveDesktopShortcut({
      key: 'w',
      code: 'KeyW',
      ctrlKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.CLOSE_ACTIVE
    });
    expect(resolveDesktopShortcut({
      key: 'w',
      code: 'KeyW',
      metaKey: true
    }, {isOverlayActive: true})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.CLOSE_ACTIVE
    });
  });

  it('resolves all tdesktop chat navigation shortcuts (Alt+Arrows, Ctrl+Tab, Ctrl+PageUp/Down)', () => {
    expect(resolveDesktopShortcut({
      key: 'ArrowUp',
      altKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT,
      direction: 'prev'
    });

    expect(resolveDesktopShortcut({
      key: 'ArrowDown',
      altKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT,
      direction: 'next'
    });

    expect(resolveDesktopShortcut({
      key: 'Tab',
      code: 'Tab',
      ctrlKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT,
      direction: 'next'
    });

    expect(resolveDesktopShortcut({
      key: 'Tab',
      code: 'Tab',
      ctrlKey: true,
      shiftKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT,
      direction: 'prev'
    });

    // Does not hijack Cmd+Tab on macOS
    expect(resolveDesktopShortcut({
      key: 'Tab',
      code: 'Tab',
      metaKey: true
    }, {isOverlayActive: false})).toBeNull();

    expect(resolveDesktopShortcut({
      key: 'PageDown',
      code: 'PageDown',
      ctrlKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT,
      direction: 'next'
    });

    expect(resolveDesktopShortcut({
      key: 'PageUp',
      code: 'PageUp',
      ctrlKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_CHAT,
      direction: 'prev'
    });
  });

  it('resolves folder switching, cyclic folder navigation, All Chats, and ? shortcuts legend', () => {
    expect(resolveDesktopShortcut({
      key: '1',
      code: 'Digit1',
      altKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.SWITCH_FOLDER,
      index: 0
    });

    expect(resolveDesktopShortcut({
      key: '8',
      code: 'Digit8',
      altKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.SWITCH_FOLDER,
      index: 7
    });

    expect(resolveDesktopShortcut({
      key: '9',
      code: 'Digit9',
      altKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.SWITCH_LAST_FOLDER
    });

    // Ctrl+1..4 belongs to Ugram's top-bar multimodal tabs and must not be captured here
    expect(resolveDesktopShortcut({
      key: '1',
      code: 'Digit1',
      ctrlKey: true
    }, {isOverlayActive: false})).toBeNull();

    expect(resolveDesktopShortcut({
      key: 'ArrowDown',
      ctrlKey: true,
      shiftKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_FOLDER,
      direction: 'next'
    });

    expect(resolveDesktopShortcut({
      key: 'ArrowUp',
      ctrlKey: true,
      shiftKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.NAVIGATE_FOLDER,
      direction: 'prev'
    });

    // Does not hijack macOS Cmd+Shift+Arrow text selection
    expect(resolveDesktopShortcut({
      key: 'ArrowUp',
      metaKey: true,
      shiftKey: true
    }, {isOverlayActive: false})).toBeNull();

    expect(resolveDesktopShortcut({
      key: 'N',
      code: 'KeyN',
      ctrlKey: true,
      shiftKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.SHOW_ALL_CHATS
    });

    expect(resolveDesktopShortcut({
      key: 'Home',
      code: 'Home',
      ctrlKey: true,
      altKey: true
    }, {isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.SHOW_ALL_CHATS
    });

    expect(resolveDesktopShortcut({
      key: '?',
      shiftKey: true
    }, {isEditable: false, isOverlayActive: false})).toEqual({
      action: DESKTOP_SHORTCUT_ACTIONS.OPEN_SHORTCUTS
    });

    expect(resolveDesktopShortcut({
      key: '?',
      shiftKey: true
    }, {isEditable: true, isOverlayActive: false})).toBeNull();
  });

  it('identifies editable and interactive targets accurately (including nested DOM nodes)', () => {
    expect(isEditableTarget({tagName: 'INPUT', type: 'text'})).toBe(true);
    expect(isEditableTarget({tagName: 'TEXTAREA'})).toBe(true);
    expect(isEditableTarget({tagName: 'DIV', isContentEditable: true})).toBe(true);
    expect(isEditableTarget({tagName: 'INPUT', type: 'checkbox'})).toBe(false);
    expect(isEditableTarget({tagName: 'DIV', isContentEditable: false})).toBe(false);

    expect(isInteractiveTarget({tagName: 'BUTTON'})).toBe(true);
    expect(isInteractiveTarget({tagName: 'A', href: 'https://telegram.org'})).toBe(true);
    expect(isInteractiveTarget({tagName: 'A'})).toBe(false);
    expect(isInteractiveTarget({tagName: 'DIV', role: 'button'})).toBe(true);
    expect(isInteractiveTarget({tagName: 'DIV', role: 'checkbox'})).toBe(true);
    expect(isInteractiveTarget({tagName: 'DIV', role: 'switch'})).toBe(true);
    expect(isInteractiveTarget({tagName: 'DIV', role: 'radio'})).toBe(true);
    expect(isInteractiveTarget({tagName: 'DIV', role: 'tab'})).toBe(true);
    expect(isInteractiveTarget({tagName: 'INPUT', type: 'checkbox'})).toBe(true);
    expect(isInteractiveTarget({tagName: 'SELECT'})).toBe(true);
    expect(isInteractiveTarget({tagName: 'SUMMARY'})).toBe(true);
    expect(isInteractiveTarget({tagName: 'VIDEO'})).toBe(true);
    expect(isInteractiveTarget({tagName: 'AUDIO'})).toBe(true);
    expect(isInteractiveTarget({tagName: 'DIV'})).toBe(false);

    // Real DOM nested icon inside a button must be recognized as interactive
    const button = document.createElement('button');
    const icon = document.createElement('span');
    button.appendChild(icon);
    expect(isInteractiveTarget(icon)).toBe(true);
    expect(resolveDesktopShortcut({
      key: ' ',
      code: 'Space',
      target: icon
    }, {isOverlayActive: false})).toBeNull();
  });

  it('switches, cycles, and jumps to All Chats folders cleanly', () => {
    const onClick = vi.fn();
    let selectedFolderIndex = 0;
    const foldersSource = {
      getSnapshot: () => ({
        folderItems: [{id: 2}, {id: 0}, {id: 5}],
        selectedFolderId: [2, 0, 5][selectedFolderIndex],
        selectedFolderIndex,
        onClick: (idx) => {
          selectedFolderIndex = idx;
          onClick(idx);
        }
      })
    };

    expect(switchFolderByHotkey(1, foldersSource)).toBe(true);
    expect(onClick).toHaveBeenLastCalledWith(1);
    expect(switchFolderByHotkey(-1, foldersSource)).toBe(true);
    expect(onClick).toHaveBeenLastCalledWith(2);
    expect(switchFolderByHotkey(6, foldersSource)).toBe(false);

    // Cyclic next wraps from index 2 -> 0
    expect(navigateFolderByHotkey('next', foldersSource)).toBe(true);
    expect(onClick).toHaveBeenLastCalledWith(0);
    // Cyclic prev wraps from index 0 -> 2
    expect(navigateFolderByHotkey('prev', foldersSource)).toBe(true);
    expect(onClick).toHaveBeenLastCalledWith(2);

    // All Chats finds FOLDER_ID_ALL (id === 0) at index 1
    expect(switchToAllChatsFolder(foldersSource)).toBe(true);
    expect(onClick).toHaveBeenLastCalledWith(1);
  });

  it('dispatches all actions cleanly, guards Ctrl+W preventDefault, and is HMR-safe via Symbol.for', () => {
    const onClick = vi.fn();
    const foldersSource = {
      getSnapshot: () => ({
        folderItems: [{id: 0}, {id: 2}, {id: 5}],
        selectedFolderId: 0,
        selectedFolderIndex: 0,
        onClick
      })
    };

    const target = new EventTarget();
    const openSwitcher1 = vi.fn();
    const openSwitcher2 = vi.fn();
    const openSearch = vi.fn();
    const searchInChat = vi.fn();
    const openSavedMessages = vi.fn();
    const openSettings = vi.fn();
    const openContacts = vi.fn();
    let hasActiveToClose = false;
    const closeActive = vi.fn(() => hasActiveToClose);
    const openShortcuts = vi.fn();
    const navigateChat = vi.fn();

    initDesktopShortcuts({
      target,
      foldersSource,
      onOpenQuickSwitcher: openSwitcher1,
      isOverlayActive: () => false
    });

    // Second registration replaces the first via Symbol.for (HMR-safe, no duplicate triggers)
    const handle = initDesktopShortcuts({
      target,
      foldersSource,
      onOpenSearch: openSearch,
      onSearchInChat: searchInChat,
      onOpenQuickSwitcher: openSwitcher2,
      onOpenSavedMessages: openSavedMessages,
      onOpenSettings: openSettings,
      onOpenContacts: openContacts,
      onCloseActive: closeActive,
      onOpenShortcuts: openShortcuts,
      onNavigateChat: navigateChat,
      isOverlayActive: () => false
    });

    target.dispatchEvent(new KeyboardEvent('keydown', {key: ' ', code: 'Space', cancelable: true}));
    expect(openSearch).toHaveBeenCalledTimes(1);

    target.dispatchEvent(new KeyboardEvent('keydown', {key: 'f', code: 'KeyF', ctrlKey: true, cancelable: true}));
    expect(searchInChat).toHaveBeenCalledTimes(1);

    target.dispatchEvent(new KeyboardEvent('keydown', {key: 'k', code: 'KeyK', ctrlKey: true, cancelable: true}));
    expect(openSwitcher1).not.toHaveBeenCalled();
    expect(openSwitcher2).toHaveBeenCalledTimes(1);

    target.dispatchEvent(new KeyboardEvent('keydown', {key: '0', code: 'Digit0', ctrlKey: true, cancelable: true}));
    expect(openSavedMessages).toHaveBeenCalledTimes(1);

    target.dispatchEvent(new KeyboardEvent('keydown', {key: ',', code: 'Comma', ctrlKey: true, cancelable: true}));
    expect(openSettings).toHaveBeenCalledTimes(1);

    target.dispatchEvent(new KeyboardEvent('keydown', {key: 'j', code: 'KeyJ', ctrlKey: true, cancelable: true}));
    expect(openContacts).toHaveBeenCalledTimes(1);

    // Ctrl+W does NOT preventDefault when nothing is open to close
    const closeEventNoop = new KeyboardEvent('keydown', {key: 'w', code: 'KeyW', ctrlKey: true, cancelable: true});
    target.dispatchEvent(closeEventNoop);
    expect(closeActive).toHaveBeenCalledTimes(1);
    expect(closeEventNoop.defaultPrevented).toBe(false);

    // Ctrl+W DOES preventDefault when a chat or overlay is closed
    hasActiveToClose = true;
    const closeEventHandled = new KeyboardEvent('keydown', {key: 'w', code: 'KeyW', ctrlKey: true, cancelable: true});
    target.dispatchEvent(closeEventHandled);
    expect(closeActive).toHaveBeenCalledTimes(2);
    expect(closeEventHandled.defaultPrevented).toBe(true);

    target.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', altKey: true, cancelable: true}));
    target.dispatchEvent(new KeyboardEvent('keydown', {key: 'Tab', code: 'Tab', ctrlKey: true, shiftKey: true, cancelable: true}));
    target.dispatchEvent(new KeyboardEvent('keydown', {key: 'PageDown', code: 'PageDown', ctrlKey: true, cancelable: true}));
    expect(navigateChat).toHaveBeenNthCalledWith(1, 'next');
    expect(navigateChat).toHaveBeenNthCalledWith(2, 'prev');
    expect(navigateChat).toHaveBeenNthCalledWith(3, 'next');

    target.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', ctrlKey: true, shiftKey: true, cancelable: true}));
    expect(onClick).toHaveBeenLastCalledWith(1);

    target.dispatchEvent(new KeyboardEvent('keydown', {key: 'N', code: 'KeyN', ctrlKey: true, shiftKey: true, cancelable: true}));
    expect(onClick).toHaveBeenLastCalledWith(0);

    target.dispatchEvent(new KeyboardEvent('keydown', {key: '?', shiftKey: true, cancelable: true}));
    expect(openShortcuts).toHaveBeenCalledTimes(1);

    handle.dispose();
    target.dispatchEvent(new KeyboardEvent('keydown', {key: 'k', code: 'KeyK', ctrlKey: true, cancelable: true}));
    expect(openSwitcher2).toHaveBeenCalledTimes(1);
  });

  it('exposes canonical shortcut definitions for every action in the registry', () => {
    const definedActions = new Set(DESKTOP_SHORTCUT_DEFINITIONS.map((def) => def.action));
    for(const action of Object.values(DESKTOP_SHORTCUT_ACTIONS)) {
      expect(definedActions.has(action)).toBe(true);
    }
  });
});
