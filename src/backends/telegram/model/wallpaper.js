import {ChatThemeKind} from '@backend/model/kinds.js';
import localWallPaper from '@helpers/localSettings/wallPaper';

const CHAT_THEME_KIND_MAP = Object.freeze({
  chatTheme: ChatThemeKind.EMOJI,
  chatThemeUniqueGift: ChatThemeKind.UNIQUE_GIFT
});

export default Object.freeze({
  ...localWallPaper,
  chatThemeKind: (theme) => (theme && CHAT_THEME_KIND_MAP[theme._]) || ChatThemeKind.UNKNOWN,
  isDark: (wallPaper) => !!wallPaper?.pFlags?.dark,
  isDefaultTheme: (theme) => !!theme?.pFlags?.default
});
