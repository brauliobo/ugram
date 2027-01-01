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

function featuredPage(store, sets) {
  const unread = sets.filter(({set}) => store.unreadIds.has(set.id)).map(({set}) => set.id);
  return {_: 'messages.featuredStickers', pFlags: {}, hash: sets.length, count: sets.length, sets, unread};
}

export default {
  'messages.getMaskStickers'(params, {world}) {
    const sets = stickersOf(world).allStickerSets(true);
    return {_: 'messages.allStickers', hash: sets.length, sets};
  },

  'messages.getOldFeaturedStickers'({offset, limit}, {world}) {
    const store = stickersOf(world);
    const sets = store.featuredSets({older: true});
    return {...featuredPage(store, sets.slice(offset, offset + limit)), count: sets.length};
  },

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
    return featuredPage(stickersOf(world), sets);
  },

  'messages.getFeaturedEmojiStickers'(params, {world}) {
    const sets = stickersOf(world).featuredSets({emojis: true});
    return featuredPage(stickersOf(world), sets);
  },

  'messages.readFeaturedStickers'({id}, {world}) {
    for(const key of id) stickersOf(world).unreadIds.delete(String(key));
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

  'messages.installStickerSet'({stickerset, archived}, {world, me, error}) {
    const entry = stickersOf(world).installSet(stickerset, !!archived);
    if(!entry) {
      throw error('STICKERSET_INVALID');
    }
    const fullSet = {
      _: 'messages.stickerSet',
      set: entry.set,
      packs: entry.packs,
      keywords: entry.keywords,
      documents: entry.documents
    };
    if(!archived) {
      world.publish(me, {_: 'updateNewStickerSet', stickerset: fullSet});
    }
    return archived ?
      {_: 'messages.stickerSetInstallResultArchive', sets: [stickersOf(world).coveredOf(entry)]} :
      {_: 'messages.stickerSetInstallResultSuccess'};
  },

  'messages.uninstallStickerSet'({stickerset}, {world, me, error}) {
    const entry = stickersOf(world).uninstallSet(stickerset);
    if(!entry) {
      throw error('STICKERSET_INVALID');
    }
    world.publish(me, {_: 'updateStickerSets', pFlags: {}});
    return true;
  },

  'messages.reorderStickerSets'({pFlags, order}, {world, me}) {
    stickersOf(world).reorderSets(order, {emojis: !!pFlags?.emojis, masks: !!pFlags?.masks});
    world.publish(me, {_: 'updateStickerSetsOrder', pFlags: pFlags || {}, order});
    return true;
  },

  'messages.toggleStickerSets'({pFlags, stickersets}, {world, me}) {
    const store = stickersOf(world);
    const uninstall = !!pFlags?.uninstall;
    const archive = !!pFlags?.archive;
    const unarchive = !!pFlags?.unarchive;
    const list = stickersets || [];
    if(!uninstall && !archive && !unarchive) {
      for(const input of list) {
        const entry = store.getByInput(input);
        if(!entry) continue;
        if(entry.set.installed_date) {
          store.uninstallSet(input);
        } else {
          store.installSet(input, false);
        }
      }
    } else {
      store.toggleSets(list, {uninstall, archive, unarchive});
    }
    world.publish(me, {_: 'updateStickerSets', pFlags: {}});
    return true;
  },

  'messages.getArchivedStickers'({pFlags, offset_id, limit}, {world}) {
    const result = stickersOf(world).archivedSets({
      emojis: !!pFlags?.emojis,
      masks: !!pFlags?.masks,
      offsetId: offset_id,
      limit
    });
    return {_: 'messages.archivedStickers', count: result.count, sets: result.sets};
  },

  'messages.getMyStickers'({offset_id, limit}, {world}) {
    const result = stickersOf(world).mySets({offsetId: offset_id, limit});
    return {_: 'messages.myStickers', count: result.count, sets: result.sets};
  },

  'messages.getAttachedStickers'({media}, {world}) {
    return stickersOf(world).attachedSets(media);
  }
};
