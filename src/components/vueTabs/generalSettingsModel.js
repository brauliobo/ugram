import {getAccentPresetsForBase, presetThemeId} from '@config/themePresets';
import clamp from '@helpers/number/clamp';
import {rgbIntToHex} from '@helpers/color';

export const GENERAL_TEXT_SIZE_MIN = 12;
export const GENERAL_TEXT_SIZE_MAX = 20;

export const GENERAL_THEME_VARIANTS = [
  {value: 'day', langKey: 'ThemeDay', testId: 'general-theme-day'},
  {value: 'night', langKey: 'ThemeNight', testId: 'general-theme-night'},
  {value: 'light', langKey: 'ThemeLight', testId: 'general-theme-light'},
  {value: 'tinted', langKey: 'ThemeTinted', testId: 'general-theme-tinted'},
  {value: 'system', langKey: 'AutoNightSystemDefault', testId: 'general-theme-system'}
];

export const GENERAL_THEME_CARDS = [
  {value: 'day', langKey: 'ThemeDay', testId: 'general-theme-day', previewClass: 'theme-card--classic'},
  {value: 'light', langKey: 'ThemeLight', testId: 'general-theme-light', previewClass: 'theme-card--day'},
  {value: 'tinted', langKey: 'ThemeTinted', testId: 'general-theme-tinted', previewClass: 'theme-card--tinted'},
  {value: 'night', langKey: 'ThemeNight', testId: 'general-theme-night', previewClass: 'theme-card--night'}
];

export const GENERAL_AUTO_NIGHT_OPTIONS = [
  {value: 'system', langKey: 'Settings.AutoNight.System', testId: 'general-theme-system'},
  {value: 'off', langKey: 'Settings.AutoNight.Off', testId: 'general-auto-night-off'},
  {value: 'on', langKey: 'Settings.AutoNight.On', testId: 'general-auto-night-on'}
];

export const GENERAL_FONT_FAMILIES = [
  {value: 'default', langKey: 'Settings.FontFamily.Default'},
  {value: 'system', langKey: 'Settings.FontFamily.System'},
  {value: 'roboto', langKey: 'Settings.FontFamily.Roboto'},
  {value: 'inter', langKey: 'Settings.FontFamily.Inter'},
  {value: 'mono', langKey: 'Settings.FontFamily.Mono'}
];

export const GENERAL_DISTANCE_UNITS = [
  {value: 'kilometers', langKey: 'DistanceUnitsKilometers', testId: 'general-distance-kilometers'},
  {value: 'miles', langKey: 'DistanceUnitsMiles', testId: 'general-distance-miles'}
];

export const GENERAL_TIME_FORMATS = [
  {value: 'h12', langKey: 'General.TimeFormat.h12', testId: 'general-time-h12'},
  {value: 'h23', langKey: 'General.TimeFormat.h23', testId: 'general-time-h23'}
];

export function getAutoNightMode(themeSetting) {
  if(themeSetting === 'system') {
    return 'system';
  }
  if(themeSetting === 'night' || themeSetting === 'tinted') {
    return 'on';
  }
  return 'off';
}

export function resolveThemeForAutoNightMode(mode, lastThemeNames = {}) {
  if(mode === 'system') {
    return 'system';
  }
  if(mode === 'on') {
    return lastThemeNames?.dark || 'night';
  }
  return lastThemeNames?.light || 'day';
}

export function getTextSizeProgress(value) {
  return clamp((value - GENERAL_TEXT_SIZE_MIN) / (GENERAL_TEXT_SIZE_MAX - GENERAL_TEXT_SIZE_MIN) * 100, 0, 100);
}

export function getLiteModeStatusKey(enabled) {
  return enabled ? 'Checkbox.Enabled' : 'Checkbox.Disabled';
}

export function formatTimePreview(date, format, locale = 'en-us') {
  return date.toLocaleTimeString(`${locale}-u-hc-${format}`, {
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function getAccentPickerState(theme, baseTheme) {
  const presets = getAccentPresetsForBase(baseTheme);
  const showDefault = baseTheme !== 'baseThemeTinted';
  let activeId = String(theme.id ?? '');
  if(!showDefault && activeId === '' && presets.length) {
    activeId = presetThemeId(presets[0]);
  }
  return {presets, activeId, showDefault};
}

export function getAccentCircleStyle(preset) {
  const accent = rgbIntToHex(preset.accent_color);
  const fill1 = rgbIntToHex(preset.message_colors[0] ?? preset.accent_color);
  const fill2 = preset.message_colors[1] !== undefined ? rgbIntToHex(preset.message_colors[1]) : fill1;
  return {
    '--accent-circle-ring': accent,
    '--accent-circle-fill-1': fill1,
    '--accent-circle-fill-2': fill2
  };
}
