import {MINIMAL_TGS} from '../world/reactions';
import {stickersOf} from '../world/stickers';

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

  'messages.saveRecentSticker'({id, unsave}, {world, me}) {
    const docId = id?.id;
    if(docId !== undefined) {
      stickersOf(world).saveRecent(docId, !!unsave);
      world.publish(me, {_: 'updateRecentStickers'});
    }
    return true;
  },

  'messages.clearRecentStickers'(params, {world, me}) {
    stickersOf(world).clearRecent();
    world.publish(me, {_: 'updateRecentStickers'});
    return true;
  },

  'messages.faveSticker'({id, unfave}, {world, me}) {
    const docId = id?.id;
    if(docId !== undefined) {
      stickersOf(world).fave(docId, !!unfave);
      world.publish(me, {_: 'updateFavedStickers'});
    }
    return true;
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

    if(stickerset._ === 'inputStickerSetDice') {
      const dice = stickersOf(world).diceSet(stickerset.emoticon || '🎲');
      return {_: 'messages.stickerSet', ...dice};
    }

    const name = stickerset._.slice('inputStickerSet'.length);
    const documents = stickerset._ === 'inputStickerSetEmojiDefaultTopicIcons' && world.defaultTopicIcons ?
      world.defaultTopicIcons :
      [];
    if(stickerset._ === 'inputStickerSetAnimatedEmoji') {
      const doc = world.files.document({
        mimeType: 'application/x-tgsticker',
        bytes: MINIMAL_TGS,
        attributes: [
          {_: 'documentAttributeImageSize', w: 512, h: 512},
          {_: 'documentAttributeSticker', pFlags: {}, alt: '🏠', stickerset: {_: 'inputStickerSetEmpty'}},
          {_: 'documentAttributeFilename', file_name: 'AnimatedSticker.tgs'}
        ]
      });
      return {
        _: 'messages.stickerSet',
        set: {_: 'stickerSet', pFlags: {}, id: index + 1, access_hash: index + 1, title: name, short_name: name, count: 1, hash: 0},
        packs: [{_: 'stickerPack', emoticon: '🏠', documents: [doc.id]}],
        keywords: [],
        documents: [doc]
      };
    }
    return {
      _: 'messages.stickerSet',
      set: {_: 'stickerSet', pFlags: {}, id: index + 1, access_hash: index + 1, title: name, short_name: name, count: documents.length, hash: 0},
      packs: [],
      keywords: [],
      documents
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

  'messages.searchStickerSets'({q = ''}, {world}) {
    const sets = stickersOf(world).searchSets(q, {emojis: false});
    return {_: 'messages.foundStickerSets', hash: sets.length, sets};
  },

  'messages.searchEmojiStickerSets'({q = ''}, {world}) {
    const sets = stickersOf(world).searchSets(q, {emojis: true});
    return {_: 'messages.foundStickerSets', hash: sets.length, sets};
  },

  'messages.searchCustomEmoji'({emoticon = ''}, {world}) {
    const document_id = stickersOf(world).searchCustomEmojis(emoticon);
    return {_: 'emojiList', hash: document_id.length, document_id};
  },

  'messages.getCustomEmojiDocuments'({document_id}, {world}) {
    const stickers = stickersOf(world);
    return document_id.map((id) => world.files.files.get(String(id))?.document ?? stickers.findDocument(id) ?? {_: 'documentEmpty', id});
  },

  'messages.getEmojiStickers'(params, {world}) {
    const sets = stickersOf(world).allEmojiSets();
    return {_: 'messages.allStickers', hash: sets.length, sets};
  },

  'messages.getFeaturedStickers'(params, {world}) {
    const sets = stickersOf(world).featuredSets({emojis: false});
    return {_: 'messages.featuredStickers', pFlags: {}, hash: sets.length, count: sets.length, sets, unread: []};
  },

  'messages.getFeaturedEmojiStickers'(params, {world}) {
    const sets = stickersOf(world).featuredSets({emojis: true});
    return {_: 'messages.featuredStickers', pFlags: {}, hash: sets.length, count: sets.length, sets, unread: []};
  },

  'messages.readFeaturedStickers'() {
    return true;
  },

  'messages.getEmojiGroups'(params, {world}) {
    const groups = stickersOf(world).emojiGroupDefs;
    return {_: 'messages.emojiGroups', hash: groups.length, groups};
  },

  'messages.getEmojiStickerGroups'(params, {world}) {
    const groups = stickersOf(world).emojiGroupDefs;
    return {_: 'messages.emojiGroups', hash: groups.length, groups};
  },

  'messages.getEmojiURL'({lang_code}) {
    return {_: 'emojiURL', url: `https://example.com/emoji/${lang_code}`};
  },

  'messages.getEmojiKeywords'({lang_code}, {world}) {
    const keywords = stickersOf(world).emojiKeywords();
    return {_: 'emojiKeywordsDifference', lang_code, from_version: 0, version: 1, keywords};
  },

  'messages.getEmojiKeywordsDifference'({lang_code, from_version = 0}, {world}) {
    const keywords = from_version === 0 ? stickersOf(world).emojiKeywords() : [];
    return {_: 'emojiKeywordsDifference', lang_code, from_version, version: Math.max(1, from_version), keywords};
  },

  'messages.getEmojiKeywordsLanguages'() {
    return [{_: 'emojiLanguage', lang_code: 'en'}];
  },

  'messages.getFavedStickers'(params, {world}) {
    const stickers = stickersOf(world).favedStickers();
    return {_: 'messages.favedStickers', hash: stickers.length, packs: [], stickers};
  },

  'messages.getSavedGifs'(params, {world}) {
    const gifs = stickersOf(world).savedGifs();
    return {_: 'messages.savedGifs', hash: gifs.length, gifs};
  },

  'messages.saveGif'({id, unsave}, {world, me}) {
    const docId = id?.id;
    if(docId !== undefined) {
      stickersOf(world).saveGif(docId, !!unsave);
      world.publish(me, {_: 'updateSavedGifs'});
    }
    return true;
  },

  'messages.getSavedReactionTags'() {
    return {_: 'messages.savedReactionTags', tags: [], hash: 0};
  },

  'messages.getAttachMenuBots'() {
    return {_: 'attachMenuBots', hash: 0, bots: [], users: []};
  },

  'messages.getEmojiStatusGroups'() {
    return {_: 'messages.emojiGroups', hash: 0, groups: []};
  },

  'messages.getEmojiProfilePhotoGroups'() {
    return {_: 'messages.emojiGroups', hash: 0, groups: []};
  },

  'messages.getMyStickers'() {
    return {_: 'messages.myStickers', count: 0, sets: []};
  }
};
