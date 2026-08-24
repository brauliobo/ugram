import { DESKTOP_BOTTOM_BAR_LABELS, getActiveSessionsCount, SETTINGS_NAVIGATION_ROWS, shouldShowTonStars } from './settingsModel';
describe('settings model', () => {
    it('keeps the desktop toolbar person button on Contacts', () => {
        expect(DESKTOP_BOTTOM_BAR_LABELS).toEqual(['Contacts', 'Calls', 'Chats', 'Settings']);
        expect(DESKTOP_BOTTOM_BAR_LABELS[0]).toBe('Contacts');
    });
    it('keeps every overview navigation target represented', () => {
        expect(SETTINGS_NAVIGATION_ROWS.map(({ id }) => id)).toEqual([
            'notifications',
            'data',
            'privacy',
            'general',
            'ugram',
            'powerSaving',
            'archive',
            'quickReaction',
            'folders',
            'stickers',
            'speakers',
            'language',
            'keyboard'
        ]);
    });
    it('adds the connected business bot to the sessions count', () => {
        expect(getActiveSessionsCount(3)).toBe(3);
        expect(getActiveSessionsCount(3, {})).toBe(4);
    });
    it('keeps the TON row visible for history or a non-zero balance', () => {
        expect(shouldShowTonStars(false, '0')).toBe(false);
        expect(shouldShowTonStars(false, '12')).toBe(true);
        expect(shouldShowTonStars(true, '0')).toBe(true);
    });
});
