import { CALM_DEFAULT_BACKGROUND_ID, isCalmDefaultWallpaper, isFactoryDefaultPatternWallpaper, migrateFactoryDefaultWallpaperForSwift } from '@config/app';
import { SETTINGS_INIT } from '@config/state';
import { getUgramPolicy } from '@/ugram/features/registry';
import { getNextUgramLocalFilterId, isUgramLocalFilterId, markUgramLocalFilter } from '@/ugram/features/localFilters';
import { buildMessageShotFilename } from '@/ugram/features/messageShot';
import { applyUgramUx, getUgramUxPreset } from '@/ugram/ux';
import { compileShadowHide, createShadowHideRule, importShadowHideRules, matchesShadowHide } from '@/ugram/features/shadowHide';
import { getForwardFlags } from '@/ugram/features/messageTools';
import { isRecordExpired } from '@/ugram/features/retention';
describe('ugram ghost policy', () => {
    test('defaults stay opt-in', () => {
        expect(getUgramPolicy(SETTINGS_INIT.ugram)).toEqual({
            suppressReadReceipts: false,
            suppressReadMetrics: false,
            suppressMessageViews: false,
            suppressStoryViews: false,
            suppressTyping: false,
            suppressOnline: false
        });
    });
    test('ghost toggles suppress the matching outbound signals', () => {
        expect(getUgramPolicy(Object.assign(Object.assign({}, SETTINGS_INIT.ugram), { ghostMode: {
                hideReadReceipts: true,
                hideStories: true,
                hideTyping: true,
                hideOnline: true
            } }))).toEqual({
            suppressReadReceipts: true,
            suppressReadMetrics: true,
            suppressMessageViews: true,
            suppressStoryViews: true,
            suppressTyping: true,
            suppressOnline: true
        });
    });
});
describe('ugram local filters', () => {
    test('allocates ids outside the Telegram folder range', () => {
        expect(isUgramLocalFilterId(2)).toBe(false);
        expect(isUgramLocalFilterId(10000)).toBe(true);
        expect(getNextUgramLocalFilterId([])).toBe(10000);
        expect(getNextUgramLocalFilterId([{ id: 10003 }])).toBe(10004);
        expect(markUgramLocalFilter({ id: 10000 }).ugramLocal).toBe(true);
    });
});
describe('ugram message shot', () => {
    test('names the export from peer and mid', () => {
        expect(buildMessageShotFilename(123, 456)).toBe('ugram-message-123-456.png');
    });
});
describe('ugram ux control plane', () => {
    test('defaults to the TelegramSwift reference', () => {
        expect(getUgramUxPreset(SETTINGS_INIT.ugram).id).toBe('swift');
    });
    test('applies root attributes and classes', () => {
        const root = document.createElement('div');
        applyUgramUx(SETTINGS_INIT.ugram, root);
        expect(root.dataset.ugramUxPreset).toBe('swift');
        expect(root.classList.contains('is-ugram-ux-swift')).toBe(true);
        expect(root.dataset.ugramUxDensity).toBeTruthy();
        expect(root.dataset.ugramUxMotion).toBeTruthy();
    });
    test('applies Swift shell tokens and clears them for another preset', () => {
        const root = document.createElement('div');
        const swift = applyUgramUx(SETTINGS_INIT.ugram, root);
        expect(root.style.getPropertyValue('--ugram-ux-shell-titlebar-height')).toBe(swift.preset.css['--ugram-ux-shell-toolbar-height']);
        expect(root.style.getPropertyValue('--ugram-ux-shell-titlebar-height')).toBe(root.style.getPropertyValue('--ugram-ux-shell-toolbar-height'));
        expect(root.style.getPropertyValue('--ugram-ux-shell-background')).toBe(swift.preset.css['--ugram-ux-shell-background']);
        expect(root.style.getPropertyValue('--ugram-ux-shell-font-family')).toContain('-apple-system');
        applyUgramUx(Object.assign(Object.assign({}, SETTINGS_INIT.ugram), { ux: Object.assign(Object.assign({}, SETTINGS_INIT.ugram.ux), { preset: 'webk' }) }), root);
        expect(root.style.getPropertyValue('--ugram-ux-shell-titlebar-height')).toBe('');
        expect(root.style.getPropertyValue('--ugram-ux-chat-list-row-height')).toBe('68px');
    });
    test('toggles streamer mode on the root', () => {
        const root = document.createElement('div');
        applyUgramUx(Object.assign(Object.assign({}, SETTINGS_INIT.ugram), { appearance: Object.assign(Object.assign({}, SETTINGS_INIT.ugram.appearance), { streamerMode: true }) }), root);
        expect(root.classList.contains('ugram-ux-streamer')).toBe(true);
    });
});
describe('ugram calm wallpaper migration', () => {
    test('converts only the exact factory pattern sentinel', () => {
        var _a, _b, _c, _d, _e, _f;
        const factoryWallpaper = (_c = (_b = (_a = SETTINGS_INIT.themes.find((theme) => theme.name === 'night')) === null || _a === void 0 ? void 0 : _a.settings) === null || _b === void 0 ? void 0 : _b.find((settings) => settings.base_theme._ === 'baseThemeNight')) === null || _c === void 0 ? void 0 : _c.wallpaper;
        expect(factoryWallpaper).toBeDefined();
        if (!factoryWallpaper)
            return;
        expect(isFactoryDefaultPatternWallpaper(factoryWallpaper)).toBe(true);
        const calmWallpaper = migrateFactoryDefaultWallpaperForSwift(factoryWallpaper, true, true);
        expect(calmWallpaper).toBeDefined();
        expect(calmWallpaper === null || calmWallpaper === void 0 ? void 0 : calmWallpaper._).toBe('wallPaperNoFile');
        expect(isCalmDefaultWallpaper(calmWallpaper)).toBe(true);
        expect(migrateFactoryDefaultWallpaperForSwift(calmWallpaper, true, true)).toBe(calmWallpaper);
        expect(calmWallpaper.id).toBe(CALM_DEFAULT_BACKGROUND_ID);
        expect(calmWallpaper.pFlags.dark).toBe(true);
        expect((_d = calmWallpaper.settings) === null || _d === void 0 ? void 0 : _d.intensity).toBe(0);
        expect((_e = calmWallpaper.settings) === null || _e === void 0 ? void 0 : _e.background_color).toBe(0x162230);
        expect(factoryWallpaper.slug).toBe('pattern');
        expect((_f = factoryWallpaper.settings) === null || _f === void 0 ? void 0 : _f.intensity).toBe(-50);
    });
    test('preserves selected pattern wallpapers and leaves non-Swift rendering available', () => {
        var _a, _b, _c;
        const factoryWallpaper = (_c = (_b = (_a = SETTINGS_INIT.themes.find((theme) => theme.name === 'night')) === null || _a === void 0 ? void 0 : _a.settings) === null || _b === void 0 ? void 0 : _b.find((settings) => settings.base_theme._ === 'baseThemeNight')) === null || _c === void 0 ? void 0 : _c.wallpaper;
        expect(factoryWallpaper).toBeDefined();
        if (!factoryWallpaper)
            return;
        const selectedWallpaper = Object.assign(Object.assign({}, factoryWallpaper), { id: 'selected-pattern', access_hash: 'selected-pattern' });
        expect(isFactoryDefaultPatternWallpaper(selectedWallpaper)).toBe(false);
        expect(migrateFactoryDefaultWallpaperForSwift(selectedWallpaper, true, true)).toBe(selectedWallpaper);
        expect(migrateFactoryDefaultWallpaperForSwift(factoryWallpaper, false, true)).toBe(factoryWallpaper);
    });
});
describe('ugram shadow hide', () => {
    test('rejects unsafe or invalid patterns', () => {
        expect(compileShadowHide('')).toBeUndefined();
        expect(compileShadowHide('(.*).*(.*).*(.*).*')).toBeUndefined();
        expect(compileShadowHide('(')).toBeUndefined();
        expect(createShadowHideRule('hello')).toMatchObject({ pattern: 'hello', enabled: true });
    });
    test('matches enabled rules only', () => {
        const rules = [
            { id: '1', pattern: 'secret', enabled: true },
            { id: '2', pattern: 'other', enabled: false }
        ];
        expect(matchesShadowHide(rules, 'a secret word')).toBe(true);
        expect(matchesShadowHide(rules, 'other text')).toBe(false);
    });
    test('imports only safe rules', () => {
        expect(importShadowHideRules(JSON.stringify([{ pattern: 'ok', enabled: true }]))).toHaveLength(1);
        expect(() => importShadowHideRules('{}')).toThrow();
    });
});
describe('ugram message tools', () => {
    test('maps forward modes to MTProto flags', () => {
        expect(getForwardFlags('default')).toEqual({ dropAuthor: false, dropCaptions: false });
        expect(getForwardFlags('hideSender')).toEqual({ dropAuthor: true, dropCaptions: false });
        expect(getForwardFlags('dropCaptions')).toEqual({ dropAuthor: true, dropCaptions: true });
    });
});
describe('ugram retention', () => {
    test('keeps records inside the window', () => {
        expect(isRecordExpired(Date.now(), 30)).toBe(false);
        expect(isRecordExpired(Date.now() - 31 * 86400000, 30)).toBe(true);
        expect(isRecordExpired(0, 0)).toBe(false);
    });
});
