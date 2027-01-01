import {blendWallpaperForTinted} from '@config/themePresets';
import backend from '@backend';
import {BaseThemeKind} from '@backend/model';

export const AVAILABLE_BASE_THEMES = new Set([
  BaseThemeKind.CLASSIC,
  BaseThemeKind.NIGHT,
  BaseThemeKind.DAY,
  BaseThemeKind.TINTED
]);

// Keep the preview theme name aligned with the base-theme entry that is passed to
// themeController.applyTheme. The controller uses the same normal theme path as
// the rest of the app, but scoped to each tile's own container.
export const BASE_THEME_TO_THEME_NAME = {
  [BaseThemeKind.CLASSIC]: 'day',
  [BaseThemeKind.NIGHT]: 'night',
  [BaseThemeKind.DAY]: 'light',
  [BaseThemeKind.TINTED]: 'tinted'
};

export function getThemePreview(theme, baseTheme) {
  const wallpaperModel = backend.model.wallpaper;
  const isNight = baseTheme === BaseThemeKind.NIGHT || baseTheme === BaseThemeKind.TINTED;
  const fallbackBase = isNight ? BaseThemeKind.NIGHT : BaseThemeKind.CLASSIC;
  const entry = theme.settings?.find((settings) => wallpaperModel.baseThemeKind(wallpaperModel.themeSettings(settings)?.baseTheme) === baseTheme) ??
    theme.settings?.find((settings) => wallpaperModel.baseThemeKind(wallpaperModel.themeSettings(settings)?.baseTheme) === fallbackBase) ??
    theme.settings?.[0];
  const entryKind = wallpaperModel.baseThemeKind(wallpaperModel.themeSettings(entry)?.baseTheme);
  const effectiveBase = entryKind !== BaseThemeKind.UNKNOWN ? entryKind : baseTheme;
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
    .filter((settings) => AVAILABLE_BASE_THEMES.has(wallpaperModel.baseThemeKind(wallpaperModel.themeSettings(settings)?.baseTheme)))
    .map((settings) => {
      const ts = wallpaperModel.themeSettings(settings);
      const kind = wallpaperModel.baseThemeKind(ts?.baseTheme);
      const shouldBlend = kind === BaseThemeKind.TINTED && !isCurated && settings.wallpaper;
      const wallpaper = shouldBlend ?
        blendWallpaperForTinted(settings.wallpaper, ts?.accentColor) :
        settings.wallpaper;
      return {baseTheme: kind, wallpaper};
    });
  if(!previews.some(({baseTheme}) => baseTheme === BaseThemeKind.TINTED) && !isCurated) {
    const nightEntry = theme.settings.find((settings) => wallpaperModel.baseThemeKind(wallpaperModel.themeSettings(settings)?.baseTheme) === BaseThemeKind.NIGHT);
    if(nightEntry?.wallpaper) {
      previews.push({
        baseTheme: BaseThemeKind.TINTED,
        wallpaper: blendWallpaperForTinted(nightEntry.wallpaper, wallpaperModel.themeSettings(nightEntry)?.accentColor)
      });
    }
  }
  return previews;
}
