import { blendWallpaperForTinted } from '@config/themePresets';
export const AVAILABLE_BASE_THEMES = new Set([
    'baseThemeClassic',
    'baseThemeNight',
    'baseThemeDay',
    'baseThemeTinted'
]);
// Keep the preview theme name aligned with the base-theme entry that is passed to
// themeController.applyTheme. The controller uses the same normal theme path as
// the rest of the app, but scoped to each tile's own container.
export const BASE_THEME_TO_THEME_NAME = {
    baseThemeClassic: 'day',
    baseThemeNight: 'night',
    baseThemeDay: 'light',
    baseThemeTinted: 'tinted'
};
export function getThemePreview(theme, baseTheme) {
    var _a, _b, _c, _d, _e, _f, _g;
    const isNight = baseTheme === 'baseThemeNight' || baseTheme === 'baseThemeTinted';
    const entry = (_d = (_b = (_a = theme.settings) === null || _a === void 0 ? void 0 : _a.find((settings) => settings.base_theme._ === baseTheme)) !== null && _b !== void 0 ? _b : (_c = theme.settings) === null || _c === void 0 ? void 0 : _c.find((settings) => settings.base_theme._ === (isNight ? 'baseThemeNight' : 'baseThemeClassic'))) !== null && _d !== void 0 ? _d : (_e = theme.settings) === null || _e === void 0 ? void 0 : _e[0];
    const effectiveBase = (_f = entry === null || entry === void 0 ? void 0 : entry.base_theme._) !== null && _f !== void 0 ? _f : baseTheme;
    const virtualTheme = Object.assign(Object.assign({}, theme), { name: (_g = BASE_THEME_TO_THEME_NAME[effectiveBase]) !== null && _g !== void 0 ? _g : (isNight ? 'night' : 'day'), settings: entry ? [entry] : theme.settings });
    return { virtualTheme, effectiveBase };
}
export function getThemeWallpaperPreviews(theme) {
    var _a;
    const themeId = String((_a = theme.id) !== null && _a !== void 0 ? _a : '');
    const isCurated = themeId === '' || themeId.startsWith('preset:');
    const previews = theme.settings
        .filter((settings) => AVAILABLE_BASE_THEMES.has(settings.base_theme._))
        .map((settings) => {
        const shouldBlend = settings.base_theme._ === 'baseThemeTinted' && !isCurated && settings.wallpaper;
        const wallpaper = shouldBlend ?
            blendWallpaperForTinted(settings.wallpaper, settings.accent_color) :
            settings.wallpaper;
        return { baseTheme: settings.base_theme._, wallpaper };
    });
    if (!previews.some(({ baseTheme }) => baseTheme === 'baseThemeTinted') && !isCurated) {
        const nightEntry = theme.settings.find((settings) => settings.base_theme._ === 'baseThemeNight');
        if (nightEntry === null || nightEntry === void 0 ? void 0 : nightEntry.wallpaper) {
            previews.push({
                baseTheme: 'baseThemeTinted',
                wallpaper: blendWallpaperForTinted(nightEntry.wallpaper, nightEntry.accent_color)
            });
        }
    }
    return previews;
}
