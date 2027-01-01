import {DEFAULT_PALETTES, nearestTintedBaseColor, tintedBaseWallpaperFor} from '@backend/themePresets';
import {baseThemeTlForKind} from './baseTheme';

export function backgroundColors(settings) {
  return settings ? [
    settings.background_color,
    settings.second_background_color,
    settings.third_background_color,
    settings.fourth_background_color
  ] : [];
}

function patternColors({dark, intensity, colors}) {
  return {
    intensity: dark ? -intensity : intensity,
    background_color: colors[0],
    second_background_color: colors[1],
    third_background_color: colors[2],
    fourth_background_color: colors[3]
  };
}

function themeSettings({accentColor, messageColors, wallpaper}, base, wallpaperId) {
  return {
    _: 'themeSettings',
    pFlags: {},
    base_theme: {_: baseThemeTlForKind(base)},
    accent_color: accentColor,
    message_colors: messageColors,
    wallpaper: wallpaper && {
      _: 'wallPaper',
      pFlags: {default: true, pattern: true, ...(wallpaper.dark && {dark: true})},
      access_hash: '',
      document: undefined,
      id: wallpaperId,
      slug: 'pattern',
      settings: {_: 'wallPaperSettings', pFlags: {}, ...patternColors(wallpaper)}
    }
  };
}

export function presetToThemeSettings(preset, base) {
  return themeSettings(preset, base, 'preset:wp:' + preset.id);
}

export const DEFAULT_THEME = {
  _: 'theme',
  access_hash: '',
  id: '',
  settings: DEFAULT_PALETTES.map((palette) => themeSettings(palette, palette.base, '')),
  slug: '',
  title: '',
  emoticon: '🏠',
  pFlags: {default: true}
};

export function makeDefaultAppTheme(name) {
  return {
    ...DEFAULT_THEME,
    name,
    settings: DEFAULT_THEME.settings.map((settings, index) => ({
      ...settings,
      highlightingColor: DEFAULT_PALETTES[index].highlightingColor
    }))
  };
}

function blend(target, color) {
  const weight = 0.85;
  const channel = (shift) => Math.round(((target >> shift) & 255) * weight + ((color >> shift) & 255) * (1 - weight));
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export function blendWallpaperForTinted(wallpaper, accent) {
  const colors = backgroundColors(wallpaper.settings);
  if(colors[0] === undefined) return wallpaper;
  const target = tintedBaseWallpaperFor(nearestTintedBaseColor(accent));
  const tinted = colors.map((color, index) => color === undefined ? undefined : blend(target.colors[index], color));
  return {
    ...wallpaper,
    pFlags: {...wallpaper.pFlags, dark: true},
    settings: {...wallpaper.settings, ...patternColors({...target, colors: tinted})}
  };
}
