import type {BaseTheme} from '@layer';
import type {AppTheme, StateSettings} from '@config/state';
import {getAccentPresetsForBase, presetThemeId, type AccentPreset} from '@config/themePresets';
import type {LangPackKey} from '@lib/langPack';
import clamp from '@helpers/number/clamp';
import {rgbIntToHex} from '@helpers/color';

export type GeneralThemeVariant = StateSettings['theme'];
export type GeneralTimeFormat = StateSettings['timeFormat'];
export type GeneralDistanceUnit = StateSettings['distanceUnit'];

export type GeneralOption<Value extends string> = {
  value: Value,
  langKey: LangPackKey,
  testId: string
};

export const GENERAL_TEXT_SIZE_MIN = 12;
export const GENERAL_TEXT_SIZE_MAX = 20;

export const GENERAL_THEME_VARIANTS = [
  {value: 'day', langKey: 'ThemeDay', testId: 'general-theme-day'},
  {value: 'night', langKey: 'ThemeNight', testId: 'general-theme-night'},
  {value: 'light', langKey: 'ThemeLight', testId: 'general-theme-light'},
  {value: 'tinted', langKey: 'ThemeTinted', testId: 'general-theme-tinted'},
  {value: 'system', langKey: 'AutoNightSystemDefault', testId: 'general-theme-system'}
] as const satisfies readonly GeneralOption<GeneralThemeVariant>[];

export const GENERAL_DISTANCE_UNITS = [
  {value: 'kilometers', langKey: 'DistanceUnitsKilometers', testId: 'general-distance-kilometers'},
  {value: 'miles', langKey: 'DistanceUnitsMiles', testId: 'general-distance-miles'}
] as const satisfies readonly GeneralOption<GeneralDistanceUnit>[];

export const GENERAL_TIME_FORMATS = [
  {value: 'h12', langKey: 'General.TimeFormat.h12', testId: 'general-time-h12'},
  {value: 'h23', langKey: 'General.TimeFormat.h23', testId: 'general-time-h23'}
] as const satisfies readonly GeneralOption<GeneralTimeFormat>[];

export function getTextSizeProgress(value: number) {
  return clamp(
    (value - GENERAL_TEXT_SIZE_MIN) / (GENERAL_TEXT_SIZE_MAX - GENERAL_TEXT_SIZE_MIN) * 100,
    0,
    100
  );
}

export function getLiteModeStatusKey(enabled: boolean): LangPackKey {
  return enabled ? 'Checkbox.Enabled' : 'Checkbox.Disabled';
}

export function formatTimePreview(date: Date, format: GeneralTimeFormat, locale = 'en-us') {
  return date.toLocaleTimeString(`${locale}-u-hc-${format}`, {
    hour: '2-digit',
    minute: '2-digit'
  });
}

export type AccentPickerState = {
  presets: readonly AccentPreset[],
  activeId: string,
  showDefault: boolean
};

export function getAccentPickerState(
  theme: Pick<AppTheme, 'id'>,
  baseTheme: BaseTheme['_']
): AccentPickerState {
  const presets = getAccentPresetsForBase(baseTheme);
  const showDefault = baseTheme !== 'baseThemeTinted';
  let activeId = String(theme.id ?? '');

  if(!showDefault && activeId === '' && presets.length) {
    activeId = presetThemeId(presets[0]);
  }

  return {presets, activeId, showDefault};
}

export function getAccentCircleStyle(preset: AccentPreset): Record<string, string> {
  const accent = rgbIntToHex(preset.accent_color);
  const fill1 = rgbIntToHex(preset.message_colors[0] ?? preset.accent_color);
  const fill2 = preset.message_colors[1] !== undefined ? rgbIntToHex(preset.message_colors[1]) : fill1;

  return {
    '--accent-circle-ring': accent,
    '--accent-circle-fill-1': fill1,
    '--accent-circle-fill-2': fill2
  };
}
