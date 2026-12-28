import {
  DESKTOP_SHORTCUT_ACTIONS,
  DESKTOP_SHORTCUTS_SYMBOL,
  initDesktopShortcuts,
  isEditableTarget,
  resolveDesktopShortcut,
  switchFolderByHotkey
} from '@lib/desktopShortcuts';

describe('desktopShortcuts', () => {
  afterEach(() => {
    globalThis[DESKTOP_SHORTCUTS_SYMBOL]?.dispose?.();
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

    // Preserves Ctrl+K link insertion when text is selected inside an editable input
    expect(resolveDesktopShortcut({
      key: 'k',
      code: 'KeyK',
      ctrlKey: true
    }, {isEditable: true, hasSelection: true, isOverlayActive: false})).toBeNull();
  });

  it('binds Alt+1..8 and Alt+9 to folder switching without conflicting with Ctrl+1..4', () => {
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
  });

  it('resolves Alt+ArrowUp/Down for chat navigation and ? outside inputs for shortcuts legend', () => {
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

  it('identifies editable targets accurately', () => {
    expect(isEditableTarget({tagName: 'INPUT', type: 'text'})).toBe(true);
    expect(isEditableTarget({tagName: 'TEXTAREA'})).toBe(true);
    expect(isEditableTarget({tagName: 'DIV', isContentEditable: true})).toBe(true);
    expect(isEditableTarget({tagName: 'INPUT', type: 'checkbox'})).toBe(false);
    expect(isEditableTarget({tagName: 'DIV', isContentEditable: false})).toBe(false);
  });

  it('switches folders and is idempotent / HMR-safe via Symbol.for', () => {
    const onClick = vi.fn();
    const foldersSource = {
      getSnapshot: () => ({
        folderItems: [{id: 0}, {id: 2}, {id: 5}],
        onClick
      })
    };

    expect(switchFolderByHotkey(1, foldersSource)).toBe(true);
    expect(onClick).toHaveBeenCalledWith(1);
    expect(switchFolderByHotkey(-1, foldersSource)).toBe(true);
    expect(onClick).toHaveBeenCalledWith(2);
    expect(switchFolderByHotkey(6, foldersSource)).toBe(false);

    const target = new EventTarget();
    const openSwitcher1 = vi.fn();
    const openSwitcher2 = vi.fn();
    const openShortcuts = vi.fn();
    const navigateChat = vi.fn();

    initDesktopShortcuts({
      target,
      foldersSource,
      onOpenQuickSwitcher: openSwitcher1,
      onOpenShortcuts: openShortcuts,
      onNavigateChat: navigateChat,
      isOverlayActive: () => false
    });

    // Second registration replaces the first via Symbol.for (HMR-safe, no duplicate triggers)
    const handle = initDesktopShortcuts({
      target,
      foldersSource,
      onOpenQuickSwitcher: openSwitcher2,
      onOpenShortcuts: openShortcuts,
      onNavigateChat: navigateChat,
      isOverlayActive: () => false
    });

    target.dispatchEvent(new KeyboardEvent('keydown', {key: 'k', code: 'KeyK', ctrlKey: true, cancelable: true}));
    expect(openSwitcher1).not.toHaveBeenCalled();
    expect(openSwitcher2).toHaveBeenCalledTimes(1);

    target.dispatchEvent(new KeyboardEvent('keydown', {key: '?', shiftKey: true, cancelable: true}));
    expect(openShortcuts).toHaveBeenCalledTimes(1);

    target.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', altKey: true, cancelable: true}));
    expect(navigateChat).toHaveBeenCalledWith('next');

    handle.dispose();
    target.dispatchEvent(new KeyboardEvent('keydown', {key: 'k', code: 'KeyK', ctrlKey: true, cancelable: true}));
    expect(openSwitcher2).toHaveBeenCalledTimes(1);
  });
});
