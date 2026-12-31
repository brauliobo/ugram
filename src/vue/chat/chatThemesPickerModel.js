import {blendWallpaperForTinted} from '@config/themePresets';
import backend from '@backend';
import {BaseThemeKind} from '@backend/model';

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
  const isNight = baseTheme === 'baseThemeNight' || baseTheme === 'baseThemeTinted';
  const entry = theme.settings?.find((settings) => settings.base_theme._ === baseTheme) ??
    theme.settings?.find((settings) => settings.base_theme._ === (isNight ? 'baseThemeNight' : 'baseThemeClassic')) ??
    theme.settings?.[0];
  const effectiveBase = entry?.base_theme._ ?? baseTheme;
  const virtualTheme = Object.assign({}, theme, {
    name: BASE_THEME_TO_THEME_NAME[effectiveBase] ?? (isNight ? 'night' : 'day'),
    settings: entry ? [entry] : theme.settings
  });
  return {virtualTheme, effectiveBase};
}

export function getThemeWallpaperPreviews(theme) {
  const wallpaperModel = backend.model.wallpaper;
  const themeId = String(theme.id ?? '');
  const isCurated = themeId === '' || themeId.startsWith('preset:');
  const previews = theme.settings
    .filter((settings) => AVAILABLE_BASE_THEMES.has(settings.base_theme._))
    .map((settings) => {
      const kind = wallpaperModel.baseThemeKind(settings.base_theme);
      const shouldBlend = kind === BaseThemeKind.TINTED && !isCurated && settings.wallpaper;
      const wallpaper = shouldBlend ?
        blendWallpaperForTinted(settings.wallpaper, settings.accent_color) :
        settings.wallpaper;
      return {baseTheme: settings.base_theme._, wallpaper};
    });
  if(!previews.some(({baseTheme}) => baseTheme === 'baseThemeTinted') && !isCurated) {
    const nightEntry = theme.settings.find((settings) => wallpaperModel.baseThemeKind(settings.base_theme) === BaseThemeKind.NIGHT);
    if(nightEntry?.wallpaper) {
      previews.push({
        baseTheme: 'baseThemeTinted',
        wallpaper: blendWallpaperForTinted(nightEntry.wallpaper, nightEntry.accent_color)
      });
    }
  }
  return previews;
}
