import { formatShortcutCombo, getNewLineKeys, getPasscodeLockKeys, KEYBOARD_SHORTCUT_SECTIONS, labelForKey } from '@components/vueTabs/keyboardShortcutsModel';
describe('keyboard shortcuts model', () => {
    it('keeps platform-specific labels and combo formatting', () => {
        expect(labelForKey('ctrl', true)).toBe('⌘');
        expect(labelForKey('ctrl', false)).toBe('Ctrl');
        expect(labelForKey('enter', true)).toBe('↵');
        expect(labelForKey('enter', false)).toBe('Enter');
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
    it('reacts to Send shortcut changes and passcode lock state', () => {
        expect(getNewLineKeys('enter')).toEqual(['shift', 'enter']);
        expect(getNewLineKeys('ctrlEnter')).toEqual(['enter']);
        expect(getPasscodeLockKeys({ enabled: false, lockShortcutEnabled: true, lockShortcut: ['Ctrl'] })).toBeUndefined();
        expect(getPasscodeLockKeys({ enabled: true, lockShortcutEnabled: false, lockShortcut: ['Ctrl'] })).toBeUndefined();
        expect(getPasscodeLockKeys({ enabled: true, lockShortcutEnabled: true, lockShortcut: ['Ctrl', 'Shift'] })).toEqual(['Ctrl', 'Shift', 'L']);
    });
});
