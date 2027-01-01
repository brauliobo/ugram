import {MINIMAL_TGS} from './reactions';
import {mediaOf} from './media';
import {makeWebp} from './mediaBytes';

const STICKER_STORE = Symbol.for('ugram.stickerStore');
const DC_ID = 2;

export function stickersOf(world) {
  return (world[STICKER_STORE] ??= new StickerStore(world));
}

export class StickerStore {
  sets = new Map();
  systemSets = new Map();
  installedIds = [];
  archivedIds = new Set();
  olderIds = new Set();
  unreadIds = new Set();
  recentIds = [];
  favedIds = [];
  gifs = [];
  savedGifIds = [];
  emojiGroupDefs = [];
  extraCustomEmojis = new Map();
  diceSets = new Map();
  emojiKeywordMap = new Map();
  attachedByMediaId = new Map();
  nextSetId = 500001;

  constructor(world) {
    this.world = world;
  }

  addGif({keywords = ['happy'], saved = false, width = 120, height = 90} = {}) {
    let gifBot = [...this.world.users.values()].find((u) => (u.username || '').toLowerCase() === 'gif');
    if(!gifBot) {
      gifBot = this.world.addUser({firstName: 'Tenor', username: 'gif', bot: true});
    }
    if(!this._gifInlineHooked) {
      this._gifInlineHooked = true;
      const prevInlineBotResults = this.world.inlineBotResults;
      this.world.inlineBotResults = (params) => {
        if(params.botId === gifBot.id) {
          const docs = this.searchGifs(params.query);
          return {
            gallery: true,
            results: docs.map((document) => ({
              _: 'botInlineMediaResult',
              pFlags: {},
              id: `gif_${document.id}`,
              type: 'gif',
              document,
              send_message: {_: 'botInlineMessageMediaAuto', pFlags: {}, message: ''}
            }))
          };
        }
        return prevInlineBotResults?.(params);
      };
    }
    const doc = mediaOf(this.world).gif({width, height});
    this.gifs.push({doc, keywords});
    if(saved) {
      this.savedGifIds.unshift(String(doc.id));
    }
    return doc;
  }

  addEmojiGroup({title = 'Mood', emoticons = ['😀']} = {}) {
    const doc = mediaOf(this.world).registerDocument({
      mimeType: 'image/webp',
      bytes: makeWebp({width: 64, height: 64}),
      width: 64,
      height: 64,
      thumb: true,
      stripped: true,
      attributes: [
        {_: 'documentAttributeImageSize', w: 64, h: 64},
        {_: 'documentAttributeFilename', file_name: 'emoji_group.webp'},
        {_: 'documentAttributeCustomEmoji', pFlags: {}, alt: emoticons[0] || '😀', stickerset: {_: 'inputStickerSetEmpty'}}
      ]
    });
    this.extraCustomEmojis.set(String(doc.id), doc);
    const group = {_: 'emojiGroup', title, icon_emoji_id: String(doc.id), emoticons};
    this.emojiGroupDefs.push(group);
    return group;
  }

  fave(id, unfave = false) {
    const target = String(id);
    this.favedIds = this.favedIds.filter((entry) => entry !== target);
    if(!unfave) {
      this.favedIds.unshift(target);
    }
  }

  saveRecent(id, unsave = false) {
    const target = String(id);
    this.recentIds = this.recentIds.filter((entry) => entry !== target);
    if(!unsave) {
      this.recentIds.unshift(target);
    }
  }

  clearRecent() {
    this.recentIds = [];
  }

  saveGif(id, unsave = false) {
    const target = String(id);
    this.savedGifIds = this.savedGifIds.filter((entry) => entry !== target);
    if(!unsave) {
      this.savedGifIds.unshift(target);
    }
  }

  favedStickers() {
    return this.favedIds.map((id) => this.findDocument(id)).filter(Boolean);
  }

  savedGifs() {
    return this.savedGifIds
      .map((id) => this.gifs.find((g) => String(g.doc.id) === id)?.doc ?? mediaOf(this.world).documents.get(id)?.meta)
      .filter(Boolean);
  }

  searchGifs(query = '') {
    const q = query.trim().toLowerCase();
    return this.gifs
      .filter(({keywords}) => !q || keywords.some((kw) => kw.toLowerCase().includes(q) || q.includes(kw.toLowerCase())))
      .map(({doc}) => doc);
  }

  featuredSets({emojis = false, older = false} = {}) {
    return [...this.sets.values()]
      .filter((entry) => this.olderIds.has(entry.set.id) === older && !entry.set.pFlags.masks)
      .filter((entry) => !this.installedIds.includes(entry.set.id) && !this.archivedIds.has(entry.set.id))
      .filter((entry) => Boolean(entry.set.pFlags?.emojis) === emojis)
      .map((entry) => ({_: 'stickerSetCovered', set: entry.set, cover: entry.documents[0]}))
      .filter((c) => Boolean(c.cover));
  }

  searchSets(q = '', {emojis = false} = {}) {
    const query = q.trim().toLowerCase();
    return [...this.sets.values()]
      .filter((entry) => Boolean(entry.set.pFlags?.emojis) === emojis)
      .filter((entry) => !query || entry.set.title.toLowerCase().includes(query) || entry.set.short_name.toLowerCase().includes(query))
      .map((entry) => ({_: 'stickerSetCovered', set: entry.set, cover: entry.documents[0]}))
      .filter((c) => Boolean(c.cover));
  }

  searchCustomEmojis(emoticon = '') {
    const needle = emoticon.trim();
    const ids = [];
    for(const entry of this.sets.values()) {
      if(!entry.set.pFlags?.emojis) {
        continue;
      }
      for(const doc of entry.documents) {
        const attr = doc.attributes?.find((a) => a._ === 'documentAttributeCustomEmoji');
        if(!needle || (attr?.alt && needle.includes(attr.alt))) {
          ids.push(doc.id);
        }
      }
    }
    return ids;
  }

  addSet({
    title = 'Sticker Pack',
    shortName,
    emojis = false,
    masks = false,
    installed = true,
    archived = false,
    creator = false,
    system = false,
    stickers = [{alt: '😀', keywords: ['smile']}, {alt: '🚀', keywords: ['rocket']}]
  } = {}) {
    const id = String(this.nextSetId++);
    const access_hash = String(Number(id) * 6971);
    const short_name = shortName || `pack_${id}`;
    const inputSet = {_: 'inputStickerSetID', id, access_hash};
    const media = mediaOf(this.world);

    const docs = [];
    const packsByEmoji = new Map();
    const keywords = [];

    const kwById = new Map();
    for(const item of stickers) {
      const alt = item.alt || '⭐';
      const mimeType = item.mimeType || 'image/webp';
      const width = item.width || 512;
      const height = item.height || 512;
      const bytes = item.bytes || makeWebp({width: Math.min(width, 64), height: Math.min(height, 64)});
      const attrSticker = emojis ?
        {_: 'documentAttributeCustomEmoji', pFlags: {}, alt, stickerset: inputSet} :
        {_: 'documentAttributeSticker', pFlags: {...(masks && {mask: true})}, alt, stickerset: inputSet};
      const attributes = [
        {_: 'documentAttributeImageSize', w: width, h: height},
        {_: 'documentAttributeFilename', file_name: item.fileName || (mimeType === 'application/x-tgsticker' ? 'AnimatedSticker.tgs' : mimeType === 'video/webm' ? 'sticker.webm' : 'sticker.webp')},
        attrSticker
      ];
      const doc = media.registerDocument({
        mimeType,
        attributes,
        bytes,
        width,
        height,
        thumb: item.thumb ?? true,
        stripped: item.stripped ?? true,
        ...(item.thumbBytes && {thumbBytes: item.thumbBytes})
      });
      docs.push(doc);

      if(!packsByEmoji.has(alt)) {
        packsByEmoji.set(alt, []);
      }
      packsByEmoji.get(alt).push(doc.id);

      if(item.keywords?.length) {
        keywords.push({_: 'stickerKeyword', document_id: doc.id, keyword: item.keywords});
        for(const kw of item.keywords) {
          const normalized = kw.trim().toLowerCase();
          if(!normalized) continue;
          let set = this.emojiKeywordMap.get(normalized);
          if(!set) {
            set = new Set();
            this.emojiKeywordMap.set(normalized, set);
          }
          set.add(alt);
        }
      }
    }

    const firstThumb = docs[0]?.thumbs;
    const set = {
      _: 'stickerSet',
      pFlags: {
        ...(archived && {archived: true}),
        ...(masks && {masks: true}),
        ...(emojis && {emojis: true}),
        ...(creator && {creator: true})
      },
      ...(installed && !archived && {installed_date: this.world.now}),
      id,
      access_hash,
      title,
      short_name,
      ...(firstThumb?.length && {thumbs: firstThumb, thumb_dc_id: DC_ID, thumb_version: 1}),
      count: docs.length,
      hash: Number(id)
    };

    const packs = [...packsByEmoji.entries()].map(([emoticon, documents]) => ({
      _: 'stickerPack',
      emoticon,
      documents
    }));

    const entry = {set, packs, keywords, documents: docs, creator};
    if(!system) {
      this.sets.set(id, entry);
      if(archived) {
        this.archivedIds.add(id);
      } else if(installed) {
        this.installedIds.push(id);
      }
    }
    return entry;
  }

  diceSet(emoticon = '🎲') {
    if(this.diceSets.has(emoticon)) {
      return this.diceSets.get(emoticon);
    }
    const id = String(this.nextSetId++);
    const access_hash = String(Number(id) * 6971);
    const inputSet = {_: 'inputStickerSetDice', emoticon};
    const media = mediaOf(this.world);
    const bytes = MINIMAL_TGS;
    const documents = Array.from({length: 7}, () => media.registerDocument({
      mimeType: 'application/x-tgsticker',
      bytes,
      width: 512,
      height: 512,
      thumb: true,
      stripped: true,
      attributes: [
        {_: 'documentAttributeImageSize', w: 512, h: 512},
        {_: 'documentAttributeFilename', file_name: 'AnimatedSticker.tgs'},
        {_: 'documentAttributeSticker', pFlags: {}, alt: emoticon, stickerset: inputSet}
      ]
    }));
    const set = {
      _: 'stickerSet',
      pFlags: {},
      id,
      access_hash,
      title: `Dice ${emoticon}`,
      short_name: `dice_${id}`,
      count: documents.length,
      hash: Number(id)
    };
    const result = {set, packs: [], keywords: [], documents};
    this.diceSets.set(emoticon, result);
    return result;
  }

  setSystemSet(inputType, {title, shortName, emojis = false, stickers = []} = {}) {
    const entry = this.addSet({
      title: title || inputType.replace(/^inputStickerSet/, ''),
      shortName: shortName || inputType.replace(/^inputStickerSet/, ''),
      emojis,
      installed: false,
      system: true,
      stickers
    });
    this.systemSets.set(inputType, entry);
    return entry;
  }

  getByInput(input) {
    if(!input) {
      return undefined;
    }
    if(this.systemSets.has(input._)) {
      return this.systemSets.get(input._);
    }
    if(input._ === 'inputStickerSetID') {
      const entry = this.sets.get(String(input.id));
      if(entry && String(entry.set.access_hash) === String(input.access_hash)) {
        return entry;
      }
      return undefined;
    }
    if(input._ === 'inputStickerSetShortName') {
      for(const entry of this.sets.values()) {
        if(entry.set.short_name === input.short_name) {
          return entry;
        }
      }
    }
    return undefined;
  }

  allStickerSets(masks = false) {
    return this.installedIds
      .filter((id) => !this.archivedIds.has(id))
      .map((id) => this.sets.get(id)?.set)
      .filter((s) => s && !s.pFlags?.emojis && !!s.pFlags.masks === masks);
  }

  allEmojiSets() {
    return this.installedIds
      .filter((id) => !this.archivedIds.has(id))
      .map((id) => this.sets.get(id)?.set)
      .filter((s) => s && !!s.pFlags?.emojis);
  }

  findDocument(id) {
    const target = String(id);
    if(this.extraCustomEmojis.has(target)) {
      return this.extraCustomEmojis.get(target);
    }
    for(const entry of [...this.sets.values(), ...this.systemSets.values()]) {
      const doc = entry.documents.find((d) => String(d.id) === target);
      if(doc) {
        return doc;
      }
    }
    return undefined;
  }

  recentStickers() {
    return this.recentIds.map((id) => this.findDocument(id)).filter(Boolean);
  }

  emojiKeywords() {
    return [...this.emojiKeywordMap.entries()].map(([keyword, set]) => ({
      _: 'emojiKeyword',
      keyword,
      emoticons: [...set]
    }));
  }

  searchStickers({q = '', emoticon = ''} = {}) {
    const query = q.trim().toLowerCase();
    const out = [];
    for(const entry of this.sets.values()) {
      if(entry.set.pFlags?.emojis) {
        continue;
      }
      const kwById = new Map(entry.keywords.map((k) => [String(k.document_id), k.keyword]));
      for(const doc of entry.documents) {
        const attr = doc.attributes?.find((a) => a._ === 'documentAttributeSticker');
        const alt = attr?.alt || '';
        const kws = kwById.get(String(doc.id)) || [];
        const matchesEmoticon = !emoticon || (alt && (emoticon === alt || emoticon.includes(alt)));
        const matchesQuery = !query ||
          alt.includes(query) ||
          entry.set.title.toLowerCase().includes(query) ||
          kws.some((kw) => kw.toLowerCase().includes(query));
        if(matchesEmoticon && matchesQuery) {
          out.push(doc);
        }
      }
    }
    return out;
  }

  installSet(input, archived = false) {
    const entry = this.getByInput(input);
    if(!entry) {
      return undefined;
    }
    const id = String(entry.set.id);
    this.archivedIds.delete(id);
    delete entry.set.pFlags.archived;
    if(archived) {
      delete entry.set.installed_date;
      this.installedIds = this.installedIds.filter((existing) => existing !== id);
      this.archivedIds.add(id);
      entry.set.pFlags.archived = true;
    } else {
      entry.set.installed_date = this.world.now;
      this.installedIds = [id, ...this.installedIds.filter((existing) => existing !== id)];
    }
    return entry;
  }

  uninstallSet(input) {
    const entry = this.getByInput(input);
    if(!entry) {
      return undefined;
    }
    const id = String(entry.set.id);
    delete entry.set.installed_date;
    this.installedIds = this.installedIds.filter((existing) => existing !== id);
    return entry;
  }

  reorderSets(order = [], {emojis = false, masks = false} = {}) {
    const orderStrings = order.map((id) => String(id));
    const matchesKind = (set) => Boolean(set?.pFlags?.emojis) === Boolean(emojis) && Boolean(set?.pFlags?.masks) === Boolean(masks);
    const matching = [];
    const others = [];
    for(const id of this.installedIds) {
      const entry = this.sets.get(id);
      if(entry && matchesKind(entry.set)) {
        matching.push(id);
      } else {
        others.push(id);
      }
    }
    const ordered = orderStrings.filter((id) => matching.includes(id));
    for(const id of matching) {
      if(!ordered.includes(id)) {
        ordered.push(id);
      }
    }
    this.installedIds = [...ordered, ...others];
    return ordered;
  }

  toggleSets(inputs = [], {uninstall = false, archive = false, unarchive = false} = {}) {
    const changed = [];
    for(const input of inputs) {
      const entry = this.getByInput(input);
      if(!entry) continue;
      const id = String(entry.set.id);
      if(uninstall) {
        this.uninstallSet(input);
      } else if(archive) {
        delete entry.set.installed_date;
        this.installedIds = this.installedIds.filter((existing) => existing !== id);
        this.archivedIds.add(id);
        entry.set.pFlags.archived = true;
      } else if(unarchive) {
        this.installSet(input, false);
      }
      changed.push(entry);
    }
    return changed;
  }

  coveredOf(entry) {
    return {_: 'stickerSetCovered', set: entry.set, cover: entry.documents[0]};
  }

  archivedSets({emojis = false, masks = false, offsetId = 0, limit = 100} = {}) {
    const all = [...this.sets.values()]
      .filter((entry) => this.archivedIds.has(String(entry.set.id)))
      .filter((entry) => Boolean(entry.set.pFlags?.emojis) === Boolean(emojis) && Boolean(entry.set.pFlags?.masks) === Boolean(masks))
      .map((entry) => this.coveredOf(entry));
    const offsetStr = String(offsetId || 0);
    const startIdx = offsetId ? all.findIndex((c) => String(c.set.id) === offsetStr) + 1 : 0;
    return {count: all.length, sets: all.slice(startIdx, startIdx + limit)};
  }

  mySets({offsetId = 0, limit = 100} = {}) {
    const all = [...this.sets.values()]
      .filter((entry) => entry.creator)
      .map((entry) => this.coveredOf(entry));
    const offsetStr = String(offsetId || 0);
    const startIdx = offsetId ? all.findIndex((c) => String(c.set.id) === offsetStr) + 1 : 0;
    return {count: all.length, sets: all.slice(startIdx, startIdx + limit)};
  }

  attachSetToMedia(media, entryOrSet) {
    const id = String(media?.id ?? media);
    const list = this.attachedByMediaId.get(id) || [];
    const entry = entryOrSet?.set ? entryOrSet : {set: entryOrSet, documents: []};
    list.push(entry);
    this.attachedByMediaId.set(id, list);
  }

  attachedSets(media) {
    const docOrPhotoId = media?.id?.id ?? media?.id;
    const list = this.attachedByMediaId.get(String(docOrPhotoId)) || [];
    return list.map((entry) => this.coveredOf(entry));
  }
}
