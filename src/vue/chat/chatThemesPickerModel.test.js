import { BASE_THEME_TO_THEME_NAME, getThemePreview, getThemeWallpaperPreviews } from '@/vue/chat/chatThemesPickerModel';
import { BaseThemeKind } from '@backend/model';
function wallpaper(id, backgroundColor) {
    return {
        _: 'wallPaper',
        id,
        access_hash: 'access-hash',
        slug: id,
        document: undefined,
        pFlags: {},
        settings: {
            _: 'wallPaperSettings',
            pFlags: {},
            intensity: 50,
            background_color: backgroundColor
        }
    };
}
function theme(id, settings) {
    return { id, settings };
}
describe('chatThemesPickerModel', () => {
    it('pins preview theme names to the selected base entry', () => {
        const nightWallpaper = wallpaper('night', 0x223344);
        const cloudTheme = theme('123', [{
                base_theme: { _: 'baseThemeNight' },
                accent_color: 0x0088ff,
                wallpaper: nightWallpaper
            }]);
        const preview = getThemePreview(cloudTheme, BaseThemeKind.TINTED);
        expect(BASE_THEME_TO_THEME_NAME[BaseThemeKind.NIGHT]).toBe('night');
        expect(preview.effectiveBase).toBe(BaseThemeKind.NIGHT);
        expect(preview.virtualTheme.name).toBe('night');
        expect(preview.virtualTheme.settings).toEqual([cloudTheme.settings[0]]);
    });
    it('blends cloud tinted previews and synthesizes missing tinted entries', () => {
        const classicWallpaper = wallpaper('classic', 0xaabbcc);
        const nightWallpaper = wallpaper('night', 0x223344);
        const cloudTheme = theme('123', [
            { base_theme: { _: 'baseThemeClassic' }, accent_color: 0x0088ff, wallpaper: classicWallpaper },
            { base_theme: { _: 'baseThemeNight' }, accent_color: 0x0088ff, wallpaper: nightWallpaper }
        ]);
        const previews = getThemeWallpaperPreviews(cloudTheme);
        expect(previews.map(({ baseTheme }) => baseTheme)).toEqual([
            BaseThemeKind.CLASSIC,
            BaseThemeKind.NIGHT,
            BaseThemeKind.TINTED
        ]);
        expect(previews[0].wallpaper).toBe(classicWallpaper);
        expect(previews[2].wallpaper).not.toBe(nightWallpaper);
        expect(previews[2].wallpaper.pFlags.dark).toBe(true);
    });
    it('does not synthesize or blend curated previews', () => {
        const classicWallpaper = wallpaper('classic', 0xaabbcc);
        const curatedTheme = theme('', [{
                base_theme: { _: 'baseThemeClassic' },
                accent_color: 0x0088ff,
                wallpaper: classicWallpaper
            }]);
        const previews = getThemeWallpaperPreviews(curatedTheme);
        expect(previews).toHaveLength(1);
        expect(previews[0].wallpaper).toBe(classicWallpaper);
    });
});
