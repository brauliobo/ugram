import { getAccentPresetsForBase, presetThemeId } from '@config/themePresets';
import clamp from '@helpers/number/clamp';
import { rgbIntToHex } from '@helpers/color';
export const GENERAL_TEXT_SIZE_MIN = 12;
export const GENERAL_TEXT_SIZE_MAX = 20;
export const GENERAL_THEME_VARIANTS = [
    { value: 'day', langKey: 'ThemeDay', testId: 'general-theme-day' },
    { value: 'night', langKey: 'ThemeNight', testId: 'general-theme-night' },
    { value: 'light', langKey: 'ThemeLight', testId: 'general-theme-light' },
    { value: 'tinted', langKey: 'ThemeTinted', testId: 'general-theme-tinted' },
    { value: 'system', langKey: 'AutoNightSystemDefault', testId: 'general-theme-system' }
];
export const GENERAL_DISTANCE_UNITS = [
    { value: 'kilometers', langKey: 'DistanceUnitsKilometers', testId: 'general-distance-kilometers' },
    { value: 'miles', langKey: 'DistanceUnitsMiles', testId: 'general-distance-miles' }
];
export const GENERAL_TIME_FORMATS = [
    { value: 'h12', langKey: 'General.TimeFormat.h12', testId: 'general-time-h12' },
    { value: 'h23', langKey: 'General.TimeFormat.h23', testId: 'general-time-h23' }
];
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
    var _a;
    const presets = getAccentPresetsForBase(baseTheme);
    const showDefault = baseTheme !== 'baseThemeTinted';
    let activeId = String((_a = theme.id) !== null && _a !== void 0 ? _a : '');
    if (!showDefault && activeId === '' && presets.length) {
        activeId = presetThemeId(presets[0]);
    }
    return { presets, activeId, showDefault };
}
export function getAccentCircleStyle(preset) {
    var _a;
    const accent = rgbIntToHex(preset.accent_color);
    const fill1 = rgbIntToHex((_a = preset.message_colors[0]) !== null && _a !== void 0 ? _a : preset.accent_color);
    const fill2 = preset.message_colors[1] !== undefined ? rgbIntToHex(preset.message_colors[1]) : fill1;
    return {
        '--accent-circle-ring': accent,
        '--accent-circle-fill-1': fill1,
        '--accent-circle-fill-2': fill2
    };
}
