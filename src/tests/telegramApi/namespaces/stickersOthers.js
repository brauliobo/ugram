import stickersBase from './stickers';
import {extrasFor, recentStickersFor} from '../world/others';

export default {
  'messages.getStickerSet'({stickerset}, context) {
    const sets = [...extrasFor(context.world).stickerSets.values()];
    if(stickerset?._ === 'inputStickerSetID') {
      const found = sets.find((s) => String(s.set.id) === String(stickerset.id));
      if(found) return found;
    } else if(stickerset?._ === 'inputStickerSetShortName') {
      const found = sets.find((s) => s.set.short_name === stickerset.short_name);
      if(found) return found;
    }
    return stickersBase['messages.getStickerSet']({stickerset}, context);
  },

  'messages.getAllStickers'(_params, {world}) {
    const sets = [...extrasFor(world).stickerSets.values()]
      .filter((s) => s.set.installed_date)
      .map((s) => s.set);
    return {_: 'messages.allStickers', hash: sets.length, sets};
  },

  'messages.getMyStickers'() {
    return {_: 'messages.myStickers', count: 0, sets: []};
  },

  'messages.getFeaturedStickers'(_params, {world}) {
    const sets = [...extrasFor(world).stickerSets.values()].map((s) => ({
      _: 'stickerSetCovered',
      set: s.set,
      cover: s.documents[0]
    }));
    return {_: 'messages.featuredStickers', pFlags: {}, hash: sets.length, count: sets.length, sets, unread: []};
  },

  'messages.getRecentStickers'(_params, {world, me}) {
    const stickers = recentStickersFor(world, me);
    return {
      _: 'messages.recentStickers',
      hash: stickers.length,
      packs: [],
      stickers: stickers.slice(),
      dates: stickers.map(() => world.now)
    };
  },

  'messages.saveRecentSticker'({id, unsave}, {world, me}) {
    const list = recentStickersFor(world, me);
    const docId = String(id?.id);
    const idx = list.findIndex((doc) => String(doc.id) === docId);
    if(unsave) {
      if(idx !== -1) list.splice(idx, 1);
    } else if(idx === -1) {
      const doc = world.files.files.get(Number(docId))?.document;
      if(doc) list.unshift(doc);
    }
    return true;
  },

  'messages.getEmojiGroups'() {
    return {_: 'messages.emojiGroups', hash: 0, groups: []};
  },

  'messages.getEmojiStatusGroups'() {
    return {_: 'messages.emojiGroups', hash: 0, groups: []};
  },

  'messages.getEmojiProfilePhotoGroups'() {
    return {_: 'messages.emojiGroups', hash: 0, groups: []};
  },

  'messages.getEmojiStickerGroups'() {
    return {_: 'messages.emojiGroups', hash: 0, groups: []};
  }
};
