import { getElectronHelpers } from '@helpers/electronHelpers';
import { DEFAULT_UGRAM_UX_PRESET_ID, UGRAM_UX_PRESETS } from './presets';
import { UGRAM_UX_PRESET_IDS } from './types';
const UGRAM_UX_CLASS_PREFIX = 'is-ugram-ux-';
const UGRAM_UX_DENSITY_IDS = ['compact', 'balanced', 'comfortable'];
const UGRAM_UX_MOTION_IDS = ['reduced', 'balanced', 'expressive'];
const UGRAM_UX_CSS_VARIABLE_NAMES = new Set(Object.values(UGRAM_UX_PRESETS).flatMap((preset) => Object.keys(preset.css)));
export function isUgramUxPresetId(value) {
    return typeof value === 'string' && UGRAM_UX_PRESET_IDS.indexOf(value) !== -1;
}
export function getUgramUxPresetId(settings) {
    var _a, _b, _c, _d, _e;
    const requested = (_d = (_b = (_a = settings === null || settings === void 0 ? void 0 : settings.ux) === null || _a === void 0 ? void 0 : _a.presetId) !== null && _b !== void 0 ? _b : (_c = settings === null || settings === void 0 ? void 0 : settings.ux) === null || _c === void 0 ? void 0 : _c.preset) !== null && _d !== void 0 ? _d : (_e = settings === null || settings === void 0 ? void 0 : settings.appearance) === null || _e === void 0 ? void 0 : _e.uxPreset;
    return isUgramUxPresetId(requested) ? requested : DEFAULT_UGRAM_UX_PRESET_ID;
}
export function getUgramUxPreset(settings) {
    return UGRAM_UX_PRESETS[getUgramUxPresetId(settings)];
}
export function getUgramUxCssVariables(settings) {
    return getUgramUxPreset(settings).css;
}
export function getUgramUxPolicy(settings) {
    return getUgramUxPreset(settings).policy;
}
export function applyUgramUx(settings = {}, root) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j;
    const preset = getUgramUxPreset(settings);
    const target = root !== null && root !== void 0 ? root : document.documentElement;
    const density = (_b = (_a = settings.ux) === null || _a === void 0 ? void 0 : _a.density) !== null && _b !== void 0 ? _b : preset.policy.shell.density;
    const motion = (_d = (_c = settings.ux) === null || _c === void 0 ? void 0 : _c.motion) !== null && _d !== void 0 ? _d : preset.policy.timeline.motion;
    target.dataset.ugramUxPreset = preset.id;
    target.dataset.ugramUxDensity = density;
    target.dataset.ugramUxLayout = preset.policy.shell.layout;
    target.dataset.ugramUxMenu = preset.policy.menu.style;
    target.dataset.ugramUxMotion = motion;
    target.classList.remove(...UGRAM_UX_PRESET_IDS.map((id) => `${UGRAM_UX_CLASS_PREFIX}${id}`), ...UGRAM_UX_DENSITY_IDS.map((id) => `${UGRAM_UX_CLASS_PREFIX}density-${id}`), ...UGRAM_UX_MOTION_IDS.map((id) => `${UGRAM_UX_CLASS_PREFIX}motion-${id}`));
    target.classList.add(`${UGRAM_UX_CLASS_PREFIX}${preset.id}`);
    target.classList.add(`${UGRAM_UX_CLASS_PREFIX}density-${density}`);
    target.classList.add(`${UGRAM_UX_CLASS_PREFIX}motion-${motion}`);
    target.classList.toggle('ugram-ux-extras', !!((_e = settings.appearance) === null || _e === void 0 ? void 0 : _e.localVisualExtras));
    target.classList.toggle('ugram-ux-streamer', !!((_f = settings.appearance) === null || _f === void 0 ? void 0 : _f.streamerMode));
    (_h = (_g = getElectronHelpers()) === null || _g === void 0 ? void 0 : _g.setContentProtection) === null || _h === void 0 ? void 0 : _h.call(_g, !!((_j = settings.appearance) === null || _j === void 0 ? void 0 : _j.streamerMode));
    for (const name of UGRAM_UX_CSS_VARIABLE_NAMES) {
        target.style.removeProperty(name);
    }
    for (const name in preset.css) {
        const value = preset.css[name];
        if (value !== undefined)
            target.style.setProperty(name, value);
    }
    return {
        preset,
        policy: preset.policy
    };
}
