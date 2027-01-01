import {ChatThemeKind} from '@backend/model/kinds.js';
import localWallPaper from '@/backends/shared/localSettings/wallPaper';

const CHAT_THEME_KIND_MAP = Object.freeze({
  chatTheme: ChatThemeKind.EMOJI,
  chatThemeUniqueGift: ChatThemeKind.UNIQUE_GIFT
});

export default Object.freeze({
  ...localWallPaper,
  chatThemeKind: (theme) => (theme && CHAT_THEME_KIND_MAP[theme._]) || ChatThemeKind.UNKNOWN
});
