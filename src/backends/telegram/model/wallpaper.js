import {ChatThemeKind} from '@backend/model/kinds.js';
import localWallPaper from '@/backends/shared/localSettings/wallPaper';
import {EMPTY_LIST} from './values';

const CHAT_THEME_KIND_MAP = Object.freeze({
  chatTheme: ChatThemeKind.EMOJI,
  chatThemeUniqueGift: ChatThemeKind.UNIQUE_GIFT
});

export default Object.freeze({
  ...localWallPaper,
  chatThemeKind: (theme) => (theme && CHAT_THEME_KIND_MAP[theme._]) || ChatThemeKind.UNKNOWN,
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
  ] : EMPTY_LIST)
});
