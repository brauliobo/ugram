import {createManagerService} from '../transport';

export const stickersBindings = Object.freeze({
  addRecentGif: ['appGifsManager', 'addRecentGif'],
  clearRecentStickers: ['appStickersManager', 'clearRecentStickers'],
  deleteRecentEmoji: ['appEmojiManager', 'deleteRecentEmoji'],
  faveSticker: ['appStickersManager', 'faveSticker'],
  getAllStickers: ['appStickersManager', 'getAllStickers'],
  getAnimatedEmojiSoundDocument: ['appStickersManager', 'getAnimatedEmojiSoundDocument'],
  getAnimatedEmojiSticker: ['appStickersManager', 'getAnimatedEmojiSticker'],
  getCachedCustomEmojiDocuments: ['appEmojiManager', 'getCachedCustomEmojiDocuments'],
  getCustomEmojiDocument: ['appEmojiManager', 'getCustomEmojiDocument'],
  getCustomEmojiDocuments: ['appEmojiManager', 'getCustomEmojiDocuments'],
  getCustomEmojis: ['appEmojiManager', 'getCustomEmojis'],
  getEmojiGroups: ['appEmojiManager', 'getEmojiGroups'],
  getEmojiStickers: ['appStickersManager', 'getEmojiStickers'],
  getEmojiVariants: ['appEmojiManager', 'getEmojiVariants'],
  getFavedStickersStickers: ['appStickersManager', 'getFavedStickersStickers'],
  getGifs: ['appGifsManager', 'getGifs'],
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
  prepareAndSearchEmojis: ['appEmojiManager', 'prepareAndSearchEmojis'],
  pushRecentEmoji: ['appEmojiManager', 'pushRecentEmoji'],
  reorderStickerSets: ['appStickersManager', 'reorderStickerSets'],
  saveEmojiVariant: ['appEmojiManager', 'saveEmojiVariant'],
  saveGif: ['appGifsManager', 'saveGif'],
  saveRecentSticker: ['appStickersManager', 'saveRecentSticker'],
  searchCustomEmoji: ['appEmojiManager', 'searchCustomEmoji'],
  searchGifs: ['appGifsManager', 'searchGifs'],
  searchStickers: ['appStickersManager', 'searchStickers'],
  toggleStickerSet: ['appStickersManager', 'toggleStickerSet'],
  toggleStickerSets: ['appStickersManager', 'toggleStickerSets']
});

export function createStickersService(context) {
  return createManagerService(stickersBindings, context);
}
