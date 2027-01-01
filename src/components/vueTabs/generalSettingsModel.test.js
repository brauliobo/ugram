import { GENERAL_TEXT_SIZE_MAX, GENERAL_TEXT_SIZE_MIN, formatTimePreview, getAccentCircleStyle, getAccentPickerState, getLiteModeStatusKey, getTextSizeProgress } from '@components/vueTabs/generalSettingsModel';
import { BaseThemeKind } from '@backend/model';
describe('generalSettingsModel', () => {
    it('maps the supported text-size range to a clamped progress value', () => {
        expect(getTextSizeProgress(GENERAL_TEXT_SIZE_MIN)).toBe(0);
        expect(getTextSizeProgress(16)).toBe(50);
        expect(getTextSizeProgress(GENERAL_TEXT_SIZE_MAX)).toBe(100);
        expect(getTextSizeProgress(GENERAL_TEXT_SIZE_MIN - 1)).toBe(0);
        expect(getTextSizeProgress(GENERAL_TEXT_SIZE_MAX + 1)).toBe(100);
    });
    it('keeps the lite-mode status language key framework-neutral', () => {
        expect(getLiteModeStatusKey(true)).toBe('Checkbox.Enabled');
        expect(getLiteModeStatusKey(false)).toBe('Checkbox.Disabled');
    });
    it('formats both time previews with the requested hour cycle', () => {
        const date = new Date('2024-01-02T13:05:00.000Z');
        expect(formatTimePreview(date, 'h12')).toMatch(/\d{1,2}:\d{2}/);
        expect(formatTimePreview(date, 'h23')).toMatch(/\d{2}:\d{2}/);
    });
    it('marks the tinted factory theme as the first accent preset', () => {
        const state = getAccentPickerState({ id: '' }, BaseThemeKind.TINTED);
        expect(state.showDefault).toBe(false);
        expect(state.presets.length).toBeGreaterThan(0);
        expect(state.activeId).toBe(`preset:${state.presets[0].id}`);
    });
    it('keeps the default accent choice visible on classic themes', () => {
        const state = getAccentPickerState({ id: '' }, BaseThemeKind.CLASSIC);
        expect(state.showDefault).toBe(true);
        expect(state.activeId).toBe('');
    });
    it('returns CSS variables for an accent circle without DOM dependencies', () => {
        const state = getAccentPickerState({ id: '' }, BaseThemeKind.DAY);
        const style = getAccentCircleStyle(state.presets[0]);
        expect(style['--accent-circle-ring']).toMatch(/^#[0-9a-f]{6}$/);
        expect(style['--accent-circle-fill-1']).toMatch(/^#[0-9a-f]{6}$/);
        expect(style['--accent-circle-fill-2']).toMatch(/^#[0-9a-f]{6}$/);
    });
});
