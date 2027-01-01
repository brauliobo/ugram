import {DESKTOP_SHORTCUT_DEFINITIONS} from '@lib/desktopShortcuts';
import {
  formatShortcutCombo,
  getNewLineKeys,
  getPasscodeLockKeys,
  KEYBOARD_SHORTCUT_SECTIONS,
  labelForKey
} from '@components/vueTabs/keyboardShortcutsModel';

describe('keyboard shortcuts model', () => {
  it('keeps platform-specific labels and combo formatting', () => {
    expect(labelForKey('ctrl', true)).toBe('⌘');
    expect(labelForKey('ctrl', false)).toBe('Ctrl');
    expect(labelForKey('enter', true)).toBe('↵');
    expect(labelForKey('enter', false)).toBe('Enter');
    expect(labelForKey('tab', true)).toBe('⇥');
    expect(labelForKey('tab', false)).toBe('Tab');
    expect(labelForKey('PageDown', false)).toBe('PgDn');
    expect(formatShortcutCombo(['ctrl', 'enter'], false)).toBe('Ctrl + Enter');
    expect(formatShortcutCombo(['ctrl', 'enter'], true)).toBe('⌘ + ↵');
  });

  it('contains every shortcut section and preserves representative rows', () => {
    expect(KEYBOARD_SHORTCUT_SECTIONS.map((section) => section.id)).toEqual([
      'formatting',
      'messages',
      'chat',
      'navigation',
      'media-viewer',
      'stories',
      'media-editor',
      'other'
    ]);
    expect(KEYBOARD_SHORTCUT_SECTIONS[1].rows.map((row) => row.id)).toEqual([
      'send',
      'new-line',
      'jump-to-input-start',
      'jump-to-input-end'
    ]);
    expect(KEYBOARD_SHORTCUT_SECTIONS[6].rows[1].combos).toEqual([
      ['ctrl', 'shift', 'Z'],
      ['ctrl', 'Y']
    ]);
  });

  it('stays in sync with DESKTOP_SHORTCUT_DEFINITIONS so legend never drifts from runtime bindings', () => {
    const rowsById = new Map(
      KEYBOARD_SHORTCUT_SECTIONS.flatMap((section) => section.rows.map((row) => [row.id, {section: section.id, row}]))
    );
    for(const def of DESKTOP_SHORTCUT_DEFINITIONS) {
      const entry = rowsById.get(def.id);
      expect(entry, `missing legend row for ${def.id}`).toBeDefined();
      expect(entry.section).toBe(def.section);
      expect(entry.row.combos).toEqual(def.combos);
      expect(entry.row.action).toBe(def.label);
    }
  });

  it('reacts to Send shortcut changes and passcode lock state', () => {
    expect(getNewLineKeys('enter')).toEqual(['shift', 'enter']);
    expect(getNewLineKeys('ctrlEnter')).toEqual(['enter']);
    expect(getPasscodeLockKeys({enabled: false, lockShortcutEnabled: true, lockShortcut: ['Ctrl']})).toBeUndefined();
    expect(getPasscodeLockKeys({enabled: true, lockShortcutEnabled: false, lockShortcut: ['Ctrl']})).toBeUndefined();
    expect(getPasscodeLockKeys({enabled: true, lockShortcutEnabled: true, lockShortcut: ['Ctrl', 'Shift']})).toEqual(['Ctrl', 'Shift', 'L']);
  });
});
