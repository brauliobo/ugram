import {ChatThemeKind} from '@backend/model/kinds.js';
import localWallPaper from '@/backends/shared/localSettings/wallPaper';

const CHAT_THEME_KIND_MAP = Object.freeze({
  chatTheme: ChatThemeKind.EMOJI,
  chatThemeUniqueGift: ChatThemeKind.UNIQUE_GIFT
});

export default Object.freeze({
  ...localWallPaper,
  isCreator: (theme) => !!theme?.pFlags?.creator,
  giftTheme: (theme) => theme?._ === 'chatThemeUniqueGift' ? {
    id: theme.gift.id,
    title: theme.gift.title + ' #' + theme.gift.num,
    giftSlug: theme.gift.slug,
    settings: theme.theme_settings
  } : undefined,
  chatThemeKind: (theme) => (theme && CHAT_THEME_KIND_MAP[theme._]) || ChatThemeKind.UNKNOWN
});
