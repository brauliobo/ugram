import {BaseThemeKind} from '@backend/model/kinds.js';

export const BASE_THEME_KIND_MAP = Object.freeze({
  baseThemeClassic: BaseThemeKind.CLASSIC,
  baseThemeDay: BaseThemeKind.DAY,
  baseThemeNight: BaseThemeKind.NIGHT,
  baseThemeTinted: BaseThemeKind.TINTED,
  baseThemeArctic: BaseThemeKind.ARCTIC
});

export const BASE_THEME_TL_BY_KIND = Object.freeze(
  Object.fromEntries(Object.entries(BASE_THEME_KIND_MAP).map(([tl, kind]) => [kind, tl]))
);

export function baseThemeTlForKind(kind) {
  if(!Object.hasOwn(BASE_THEME_TL_BY_KIND, kind)) {
    throw new Error(`Unknown base theme kind: ${String(kind)}`);
  }
  return BASE_THEME_TL_BY_KIND[kind];
}
