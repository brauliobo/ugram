import {createManagerService} from '../transport';
import {StickerSetRefKind} from '@backend/model/input';
import {STICKERS_LOCAL_IDS} from '@appManagers/utils/stickers/constants';

const LOCAL_STICKER_SET_MAP = Object.freeze({
  [StickerSetRefKind.EMOJI_DEFAULT_STATUSES]: STICKERS_LOCAL_IDS.DEFAULT_STATUSES,
  [StickerSetRefKind.DEFAULT_TOPIC_ICONS]: STICKERS_LOCAL_IDS.DEFAULT_TOPIC_ICONS,
  [StickerSetRefKind.TON_GIFTS]: STICKERS_LOCAL_IDS.TON_GIFTS
});

export function toTelegramLocalStickerSetId(kind) {
  if(!Object.hasOwn(LOCAL_STICKER_SET_MAP, kind)) {
    throw new Error(`Unknown local sticker set kind: ${String(kind)}`);
  }
  return LOCAL_STICKER_SET_MAP[kind];
}

export const stickersBindings = Object.freeze({
  clearRecentStickers: ['appStickersManager', 'clearRecentStickers'],
  deleteRecentEmoji: ['appEmojiManager', 'deleteRecentEmoji'],
  faveSticker: ['appStickersManager', 'faveSticker'],
  getAllStickers: ['appStickersManager', 'getAllStickers'],
  getAnimatedEmojiSoundDocument: ['appStickersManager', 'getAnimatedEmojiSoundDocument'],
  getAnimatedEmojiSticker: ['appStickersManager', 'getAnimatedEmojiSticker'],
  getCachedCustomEmojis: ['appEmojiManager', 'getCachedCustomEmojiDocuments'],
  getCustomEmoji: ['appEmojiManager', 'getCustomEmojiDocument'],
  getCustomEmojisByIds: ['appEmojiManager', 'getCustomEmojiDocuments'],
  getInstalledCustomEmojiSets: ['appEmojiManager', 'getCustomEmojis'],
  getEmojiGroups: ['appEmojiManager', 'getEmojiGroups', (type, {force, ...rest} = {}) => [type, {...rest, overwrite: force}]],
  getEmojiStickers: ['appStickersManager', 'getEmojiStickers'],
  getEmojiVariants: ['appEmojiManager', 'getEmojiVariants'],
  getFavedStickersStickers: ['appStickersManager', 'getFavedStickersStickers'],
  getFeaturedStickers: ['appStickersManager', 'getFeaturedStickers'],
  getGreetingSticker: ['appStickersManager', 'getGreetingSticker'],
  getLocalStickerSet: ['appStickersManager', 'getLocalStickerSet', (kind) => [toTelegramLocalStickerSetId(kind)]],
  getMyStickerSets: ['appStickersManager', 'getMyStickerSets'],
  getPremiumStickers: ['appStickersManager', 'getPremiumStickers'],
  getPromoPremiumStickers: ['appStickersManager', 'getPromoPremiumStickers'],
  getRecentEmojis: ['appEmojiManager', 'getRecentEmojis'],
  getRecentStickersStickers: ['appStickersManager', 'getRecentStickersStickers'],
  getStickerSet: ['appStickersManager', 'getStickerSet'],
  getStickerSetByDice: ['appStickersManager', 'getStickerSetByDice'],
  getStickerSetThumbDownloadOptions: ['appStickersManager', 'getStickerSetThumbDownloadOptions'],
  getStickersByEmoticon: ['appStickersManager', 'getStickersByEmoticon'],
  preloadAnimatedEmojiSticker: ['appStickersManager', 'preloadAnimatedEmojiSticker'],
  preloadAnimatedEmojiStickerAnimation: ['appStickersManager', 'preloadAnimatedEmojiStickerAnimation'],
  preloadSticker: ['appStickersManager', 'preloadSticker'],
  searchEmojis: ['appEmojiManager', 'prepareAndSearchEmojis'],
  pushRecentEmoji: ['appEmojiManager', 'pushRecentEmoji'],
  reorderStickerSets: ['appStickersManager', 'reorderStickerSets', ({order, emojis, masks}) => [order, emojis, masks]],
  saveEmojiVariant: ['appEmojiManager', 'saveEmojiVariant'],
  saveRecentSticker: ['appStickersManager', 'saveRecentSticker'],
  searchCustomEmoji: ['appEmojiManager', 'searchCustomEmoji'],
  searchStickerSets: ['appStickersManager', 'searchStickerSets'],
  searchStickers: ['appStickersManager', 'searchStickers'],
  toggleStickerSet: ['appStickersManager', 'toggleStickerSet'],
  toggleStickerSets: ['appStickersManager', 'toggleStickerSets']
});

export function createStickersService(context) {
  return createManagerService(stickersBindings, context);
}
