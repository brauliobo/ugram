import {BaseThemeKind, WallpaperKind} from '@backend/model/kinds.js';

const WALLPAPER_KIND_MAP = Object.freeze({
  wallPaper: WallpaperKind.FILE,
  wallPaperNoFile: WallpaperKind.SOLID
});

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

/** Readers and builders of the themes and wallpapers kept in the client settings, the same for every provider. */
export default Object.freeze({
  kind: (wallPaper) => (wallPaper && WALLPAPER_KIND_MAP[wallPaper._]) || WallpaperKind.UNKNOWN,
  baseThemeKind: (theme) => (theme && BASE_THEME_KIND_MAP[theme._]) || BaseThemeKind.UNKNOWN,
  isPattern: (wallPaper) => !!wallPaper?.pFlags?.pattern,
  isBlur: (wallPaperOrSettings) => !!(wallPaperOrSettings?.settings?.pFlags?.blur || wallPaperOrSettings?.pFlags?.blur),
  createSyntheticTheme: ({id, settings}) => ({
    _: 'theme',
    id,
    access_hash: '',
    slug: '',
    title: '',
    pFlags: {},
    settings
  }),
  createColorWallPaper: (hex) => ({
    _: 'wallPaperNoFile',
    id: 0,
    pFlags: {},
    settings: {
      _: 'wallPaperSettings',
      background_color: parseInt(hex.slice(1), 16),
      pFlags: {}
    }
  }),
  withBlur: (wallPaper, blur) => ({
    ...wallPaper,
    settings: {
      ...(wallPaper.settings || {_: 'wallPaperSettings'}),
      pFlags: {
        ...wallPaper.settings?.pFlags,
        blur: blur || undefined
      }
    }
  })
});
