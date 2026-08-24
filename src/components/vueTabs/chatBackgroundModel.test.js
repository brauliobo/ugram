import { createColorWallPaper, getWallPaperColorHex, isColorWallPaper, needBlur } from '@components/vueTabs/chatBackgroundStateModel';
describe('chatBackgroundModel', () => {
    it('normalizes color-only wallpapers to six-digit hex values', () => {
        const black = createColorWallPaper('#000000');
        const blue = createColorWallPaper('#008dd0');
        expect(black.settings.background_color).toBe(0);
        expect(getWallPaperColorHex(black)).toBe('#000000');
        expect(getWallPaperColorHex(blue)).toBe('#008dd0');
        expect(isColorWallPaper(black)).toBe(true);
    });
    it('does not treat a file wallpaper as a color-only wallpaper', () => {
        const wallpaper = {
            _: 'wallPaper',
            id: 42,
            access_hash: 'hash',
            slug: 'wallpaper',
            pFlags: {},
            document: {
                _: 'documentEmpty',
                id: '1'
            },
            settings: {
                _: 'wallPaperSettings',
                background_color: 0,
                pFlags: {}
            }
        };
        expect(getWallPaperColorHex(wallpaper)).toBe('#000000');
        expect(isColorWallPaper(wallpaper)).toBe(false);
    });
    it('respects the pattern exception when reading blur state', () => {
        const wallpaper = {
            _: 'wallPaper',
            id: 42,
            access_hash: 'hash',
            slug: 'pattern',
            pFlags: { pattern: true },
            document: {
                _: 'documentEmpty',
                id: '1'
            },
            settings: {
                _: 'wallPaperSettings',
                pFlags: { blur: true }
            }
        };
        expect(needBlur(wallpaper)).toBe(false);
        expect(needBlur(wallpaper, false)).toBe(true);
    });
});
