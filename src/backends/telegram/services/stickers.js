import {createManagerService} from '../transport';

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
  getLocalStickerSet: ['appStickersManager', 'getLocalStickerSet'],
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
