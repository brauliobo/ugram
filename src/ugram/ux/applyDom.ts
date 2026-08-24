import {getElectronHelpers} from '@helpers/electronHelpers';
import {DEFAULT_UGRAM_UX_PRESET_ID, UGRAM_UX_PRESETS} from './presets';
import {UGRAM_UX_PRESET_IDS} from './types';
import type {UgramUxApplyResult, UgramUxCssVariables, UgramUxDensity, UgramUxMotion, UgramUxPolicy, UgramUxPreset, UgramUxPresetId, UgramUxSettingsLike} from './types';

const UGRAM_UX_CLASS_PREFIX = 'is-ugram-ux-';
const UGRAM_UX_DENSITY_IDS: UgramUxDensity[] = ['compact', 'balanced', 'comfortable'];
const UGRAM_UX_MOTION_IDS: UgramUxMotion[] = ['reduced', 'balanced', 'expressive'];
const UGRAM_UX_CSS_VARIABLE_NAMES = new Set(
  Object.values(UGRAM_UX_PRESETS).flatMap((preset) => Object.keys(preset.css))
);

export function isUgramUxPresetId(value: unknown): value is UgramUxPresetId {
  return typeof value === 'string' && UGRAM_UX_PRESET_IDS.indexOf(value as UgramUxPresetId) !== -1;
}

export function getUgramUxPresetId(settings?: UgramUxSettingsLike): UgramUxPresetId {
  const requested = settings?.ux?.presetId ?? settings?.ux?.preset ?? settings?.appearance?.uxPreset;

  return isUgramUxPresetId(requested) ? requested : DEFAULT_UGRAM_UX_PRESET_ID;
}

export function getUgramUxPreset(settings?: UgramUxSettingsLike): UgramUxPreset {
  return UGRAM_UX_PRESETS[getUgramUxPresetId(settings)];
}

export function getUgramUxCssVariables(settings?: UgramUxSettingsLike): UgramUxCssVariables {
  return getUgramUxPreset(settings).css;
}

export function getUgramUxPolicy(settings?: UgramUxSettingsLike): UgramUxPolicy {
  return getUgramUxPreset(settings).policy;
}

export function applyUgramUx(settings: UgramUxSettingsLike = {}, root?: HTMLElement): UgramUxApplyResult {
  const preset = getUgramUxPreset(settings);
  const target = root ?? document.documentElement;
  const density = settings.ux?.density ?? preset.policy.shell.density;
  const motion = settings.ux?.motion ?? preset.policy.timeline.motion;

  target.dataset.ugramUxPreset = preset.id;
  target.dataset.ugramUxDensity = density;
  target.dataset.ugramUxLayout = preset.policy.shell.layout;
  target.dataset.ugramUxMenu = preset.policy.menu.style;
  target.dataset.ugramUxMotion = motion;
  target.classList.remove(
    ...UGRAM_UX_PRESET_IDS.map((id) => `${UGRAM_UX_CLASS_PREFIX}${id}`),
    ...UGRAM_UX_DENSITY_IDS.map((id) => `${UGRAM_UX_CLASS_PREFIX}density-${id}`),
    ...UGRAM_UX_MOTION_IDS.map((id) => `${UGRAM_UX_CLASS_PREFIX}motion-${id}`)
  );
  target.classList.add(`${UGRAM_UX_CLASS_PREFIX}${preset.id}`);
  target.classList.add(`${UGRAM_UX_CLASS_PREFIX}density-${density}`);
  target.classList.add(`${UGRAM_UX_CLASS_PREFIX}motion-${motion}`);
  target.classList.toggle('ugram-ux-extras', !!settings.appearance?.localVisualExtras);
  target.classList.toggle('ugram-ux-streamer', !!settings.appearance?.streamerMode);
  getElectronHelpers()?.setContentProtection?.(!!settings.appearance?.streamerMode);

  for(const name of UGRAM_UX_CSS_VARIABLE_NAMES) {
    target.style.removeProperty(name);
  }

  for(const name in preset.css) {
    const value = preset.css[name as keyof UgramUxCssVariables];
    if(value !== undefined) target.style.setProperty(name, value);
  }

  return {
    preset,
    policy: preset.policy
  };
}
