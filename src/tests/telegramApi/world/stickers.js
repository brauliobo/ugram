import {mediaOf} from './media';
import {makeWebp} from './mediaBytes';

const STICKER_STORE = Symbol.for('ugram.stickerStore');
const DC_ID = 2;

export function stickersOf(world) {
  return (world[STICKER_STORE] ??= new StickerStore(world));
}

export class StickerStore {
  sets = new Map();
  installedIds = [];
  archivedIds = new Set();
  recentIds = [];
  favedIds = [];
  savedGifs = [];
  nextSetId = 500001;

  constructor(world) {
    this.world = world;
  }

  addSet({
    title = 'Sticker Pack',
    shortName,
    emojis = false,
    masks = false,
    installed = true,
    archived = false,
    creator = false,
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
        {_: 'documentAttributeFilename', file_name: item.fileName || (mimeType === 'application/x-tgsticker' ? 'sticker.tgs' : mimeType === 'video/webm' ? 'sticker.webm' : 'sticker.webp')},
        attrSticker
      ];
      const doc = media.registerDocument({
        mimeType,
        attributes,
        bytes,
        width,
        height,
        thumb: true,
        stripped: true
      });
      docs.push(doc);

      if(!packsByEmoji.has(alt)) {
        packsByEmoji.set(alt, []);
      }
      packsByEmoji.get(alt).push(doc.id);

      if(item.keywords?.length) {
        keywords.push({_: 'stickerKeyword', document_id: doc.id, keyword: item.keywords});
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
    this.sets.set(id, entry);
    if(archived) {
      this.archivedIds.add(id);
    } else if(installed) {
      this.installedIds.push(id);
    }
    return entry;
  }

  getByInput(input) {
    if(!input) {
      return undefined;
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

  allStickerSets() {
    return this.installedIds
      .filter((id) => !this.archivedIds.has(id))
      .map((id) => this.sets.get(id)?.set)
      .filter((s) => s && !s.pFlags?.emojis);
  }

  allEmojiSets() {
    return this.installedIds
      .filter((id) => !this.archivedIds.has(id))
      .map((id) => this.sets.get(id)?.set)
      .filter((s) => s && !!s.pFlags?.emojis);
  }

  findDocument(id) {
    const target = String(id);
    for(const entry of this.sets.values()) {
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
        const matchesEmoticon = !emoticon || alt === emoticon;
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
}
