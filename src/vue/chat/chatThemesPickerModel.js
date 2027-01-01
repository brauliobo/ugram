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
  const wallpaperModel = backend.model.wallpaper;
  const isNight = baseTheme === 'baseThemeNight' || baseTheme === 'baseThemeTinted';
  const entry = theme.settings?.find((settings) => wallpaperModel.themeSettings(settings)?.baseTheme?._ === baseTheme) ??
    theme.settings?.find((settings) => wallpaperModel.themeSettings(settings)?.baseTheme?._ === (isNight ? 'baseThemeNight' : 'baseThemeClassic')) ??
    theme.settings?.[0];
  const effectiveBase = wallpaperModel.themeSettings(entry)?.baseTheme?._ ?? baseTheme;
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
    .filter((settings) => AVAILABLE_BASE_THEMES.has(wallpaperModel.themeSettings(settings)?.baseTheme?._))
    .map((settings) => {
      const ts = wallpaperModel.themeSettings(settings);
      const kind = wallpaperModel.baseThemeKind(ts?.baseTheme);
      const shouldBlend = kind === BaseThemeKind.TINTED && !isCurated && settings.wallpaper;
      const wallpaper = shouldBlend ?
        blendWallpaperForTinted(settings.wallpaper, ts?.accentColor) :
        settings.wallpaper;
      return {baseTheme: ts?.baseTheme._, wallpaper};
    });
  if(!previews.some(({baseTheme}) => baseTheme === 'baseThemeTinted') && !isCurated) {
    const nightEntry = theme.settings.find((settings) => wallpaperModel.baseThemeKind(wallpaperModel.themeSettings(settings)?.baseTheme) === BaseThemeKind.NIGHT);
    if(nightEntry?.wallpaper) {
      previews.push({
        baseTheme: 'baseThemeTinted',
        wallpaper: blendWallpaperForTinted(nightEntry.wallpaper, wallpaperModel.themeSettings(nightEntry)?.accentColor)
      });
    }
  }
  return previews;
}
