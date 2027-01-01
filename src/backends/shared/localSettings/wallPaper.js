import {BaseThemeKind, WallpaperKind} from '@backend/model/kinds.js';
import {BASE_THEME_KIND_MAP} from '@helpers/localSettings/wallPaper';

const EMPTY_LIST = Object.freeze([]);
const WALLPAPER_KIND_MAP = Object.freeze({
  wallPaper: WallpaperKind.FILE,
  wallPaperNoFile: WallpaperKind.SOLID
});

/** Readers and builders of the themes and wallpapers kept in the client settings, the same for every provider. */
export default Object.freeze({
  kind: (wallPaper) => (wallPaper && WALLPAPER_KIND_MAP[wallPaper._]) || WallpaperKind.UNKNOWN,
  baseThemeKind: (theme) => (theme && BASE_THEME_KIND_MAP[theme._]) || BaseThemeKind.UNKNOWN,
  isPattern: (wallPaper) => !!wallPaper?.pFlags?.pattern,
  isBlur: (wallPaperOrSettings) => !!(wallPaperOrSettings?.settings?.pFlags?.blur || wallPaperOrSettings?.pFlags?.blur),
  isDark: (wallPaper) => !!wallPaper?.pFlags?.dark,
  isDefaultTheme: (theme) => !!theme?.pFlags?.default,
  themeSettings: (settings) => settings && {
    baseTheme: settings.base_theme,
    accentColor: settings.accent_color,
    outboxAccentColor: settings.outbox_accent_color,
    messageColors: settings.message_colors || EMPTY_LIST
  },
  backgroundColors: (settings) => (settings ? [
    settings.background_color,
    settings.second_background_color,
    settings.third_background_color,
    settings.fourth_background_color
  ] : EMPTY_LIST),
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
