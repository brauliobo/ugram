import {stickersOf} from '../world/stickers';

/** The sets every account has for animated emoji; this server holds no stickers in them. */
const SYSTEM_SETS = [
  'inputStickerSetAnimatedEmoji',
  'inputStickerSetAnimatedEmojiAnimations',
  'inputStickerSetDice',
  'inputStickerSetEmojiGenericAnimations',
  'inputStickerSetEmojiDefaultStatuses',
  'inputStickerSetEmojiDefaultTopicIcons'
];

export default {
  'messages.getAllStickers'(params, {world}) {
    const sets = stickersOf(world).allStickerSets();
    return {_: 'messages.allStickers', hash: sets.length, sets};
  },

  'messages.getRecentStickers'(params, {world}) {
    const stickers = stickersOf(world).recentStickers();
    return {
      _: 'messages.recentStickers',
      hash: stickers.length,
      packs: [],
      stickers,
      dates: stickers.map(() => world.now)
    };
  },

  'messages.getStickerSet'({stickerset}, {world, error}) {
    const custom = stickersOf(world).getByInput(stickerset);
    if(custom) {
      return {
        _: 'messages.stickerSet',
        set: custom.set,
        packs: custom.packs,
        keywords: custom.keywords,
        documents: custom.documents
      };
    }

    const index = SYSTEM_SETS.indexOf(stickerset?._);
    if(index < 0) {
      throw error('STICKERSET_INVALID');
    }

    const name = stickerset._.slice('inputStickerSet'.length);
    return {
      _: 'messages.stickerSet',
      set: {_: 'stickerSet', pFlags: {}, id: index + 1, access_hash: index + 1, title: name, short_name: name, count: 0, hash: 0},
      packs: [],
      keywords: [],
      documents: []
    };
  },

  'messages.getStickers'({emoticon}, {world}) {
    const fromSets = stickersOf(world).searchStickers({emoticon});
    const stickers = fromSets.length ? fromSets : (emoticon.startsWith('👋') ? world.greetingStickers : []);
    return {_: 'messages.stickers', hash: stickers.length, stickers};
  },

  'messages.searchStickers'({q = '', emoticon = ''}, {world}) {
    const stickers = stickersOf(world).searchStickers({q, emoticon});
    return {_: 'messages.foundStickers', pFlags: {}, hash: stickers.length, stickers};
  },

  'messages.getCustomEmojiDocuments'({document_id}, {world}) {
    const stickers = stickersOf(world);
    return document_id.map((id) => world.files.files.get(Number(id))?.document ?? stickers.findDocument(id) ?? world.files.customEmoji(id));
  },

  'messages.getEmojiStickers'(params, {world}) {
    const sets = stickersOf(world).allEmojiSets();
    return {_: 'messages.allStickers', hash: sets.length, sets};
  },

  'messages.getEmojiKeywords'({lang_code}) {
    return {_: 'emojiKeywordsDifference', lang_code, from_version: 0, version: 1, keywords: []};
  },

  'messages.getFavedStickers'() {
    return {_: 'messages.favedStickers', hash: 0, packs: [], stickers: []};
  },

  'messages.getSavedGifs'() {
    return {_: 'messages.savedGifs', hash: 0, gifs: []};
  },

  'messages.getSavedReactionTags'() {
    return {_: 'messages.savedReactionTags', tags: [], hash: 0};
  },

  'messages.getAttachMenuBots'() {
    return {_: 'attachMenuBots', hash: 0, bots: [], users: []};
  },

  'messages.getEmojiGroups'() {
    return {_: 'messages.emojiGroups', hash: 0, groups: []};
  },

  'messages.getEmojiStickerGroups'() {
    return {_: 'messages.emojiGroups', hash: 0, groups: []};
  },

  'messages.getFeaturedStickers'() {
    return {_: 'messages.featuredStickers', pFlags: {}, hash: 0, count: 0, sets: [], unread: []};
  }
};
