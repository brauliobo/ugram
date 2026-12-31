import {BaseThemeKind, ChatThemeKind, WallpaperKind} from '@backend/model/kinds.js';

const WALLPAPER_KIND_MAP = Object.freeze({
  wallPaper: WallpaperKind.FILE,
  wallPaperNoFile: WallpaperKind.SOLID
});

const BASE_THEME_KIND_MAP = Object.freeze({
  baseThemeClassic: BaseThemeKind.CLASSIC,
  baseThemeDay: BaseThemeKind.DAY,
  baseThemeNight: BaseThemeKind.NIGHT,
  baseThemeTinted: BaseThemeKind.TINTED,
  baseThemeArctic: BaseThemeKind.ARCTIC
});

const CHAT_THEME_KIND_MAP = Object.freeze({
  chatTheme: ChatThemeKind.EMOJI,
  chatThemeUniqueGift: ChatThemeKind.UNIQUE_GIFT
});

export default Object.freeze({
  kind: (wallPaper) => (wallPaper && WALLPAPER_KIND_MAP[wallPaper._]) || WallpaperKind.UNKNOWN,
  baseThemeKind: (theme) => (theme && BASE_THEME_KIND_MAP[theme._]) || BaseThemeKind.UNKNOWN,
  chatThemeKind: (theme) => (theme && CHAT_THEME_KIND_MAP[theme._]) || ChatThemeKind.UNKNOWN,
  isPattern: (wallPaper) => !!wallPaper?.pFlags?.pattern,
  isBlur: (wallPaperOrSettings) => !!(wallPaperOrSettings?.settings?.pFlags?.blur || wallPaperOrSettings?.pFlags?.blur),
  isDark: (wallPaper) => !!wallPaper?.pFlags?.dark,
  isDefaultTheme: (theme) => !!theme?.pFlags?.default,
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
