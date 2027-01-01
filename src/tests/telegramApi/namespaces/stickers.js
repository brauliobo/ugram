import {stickerSetOf} from '../world/shell';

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
  'messages.getStickerSet'({stickerset}, {world, error}) {
    if(stickerset._ === 'inputStickerSetShortName') {
      const custom = stickerSetOf(world, stickerset.short_name);
      if(!custom) {
        throw error('STICKERSET_INVALID');
      }
      return custom;
    }
    const index = SYSTEM_SETS.indexOf(stickerset._);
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
    return {_: 'messages.stickers', hash: 0, stickers: emoticon.startsWith('👋') ? world.greetingStickers : []};
  },

  'messages.getCustomEmojiDocuments'({document_id}, {world}) {
    return document_id.map((id) => world.files.files.get(String(id))?.document ?? {_: 'documentEmpty', id});
  },

  'messages.getEmojiStickers'() {
    return {_: 'messages.allStickers', hash: 0, sets: []};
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

  'messages.getEmojiGroups'(params, {world}) {
    return {_: 'messages.emojiGroups', hash: 0, groups: world.emojiGroups?.esg || []};
  },

  'messages.getEmojiStickerGroups'(params, {world}) {
    return {_: 'messages.emojiGroups', hash: 0, groups: world.emojiGroups?.stickers || []};
  },

  'messages.getRecentStickers'() {
    return {_: 'messages.recentStickers', hash: 0, packs: [], stickers: [], dates: []};
  },

  'messages.getFeaturedStickers'() {
    return {_: 'messages.featuredStickers', pFlags: {}, hash: 0, count: 0, sets: [], unread: []};
  },

  'messages.getAllStickers'() {
    return {_: 'messages.allStickers', hash: 0, sets: []};
  }
};
