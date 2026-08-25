import fs from 'node:fs';
import path from 'node:path';
import {createColorWallPaper, getWallPaperColorHex, isColorWallPaper, needBlur, subscribeToChatBackgroundSettings} from '@components/vueTabs/chatBackgroundStateModel';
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
    it('binds settings updates to caller-owned lifecycle cleanup', () => {
        const lifecycle = {disposed: false, onDispose: vi.fn()};
        const listener = vi.fn();
        const unsubscribe = vi.fn();
        const settingsAdapter = {
            subscribe: vi.fn(() => unsubscribe)
        };

        expect(subscribeToChatBackgroundSettings(settingsAdapter, listener, lifecycle)).toBe(unsubscribe);
        expect(settingsAdapter.subscribe).toHaveBeenCalledWith(listener, lifecycle);
    });
    it('keeps the Vue settings model free from Solid and raw API ownership', () => {
        const source = fs.readFileSync(path.resolve('src/components/vueTabs/chatBackgroundModel.js'), 'utf8');
        expect(source).not.toContain("from 'solid-js");
        expect(source).not.toContain('invokeApi');
        expect(source).not.toContain("pushToState('settings'");
        expect(source).toContain("from '@lib/appSettingsContract'");
        expect(source).not.toMatch(/const wallPaper[^;]*;[\s\S]{0,300}wallPaper\s*=/);
    });
});
