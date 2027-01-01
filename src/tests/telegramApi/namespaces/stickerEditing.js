import {createHash} from 'node:crypto';
import {mediaOf} from '../world/media';
import {stickersOf} from '../world/stickers';

function inputDocument(world, input) {
  const file = mediaOf(world).documents.get(String(input.id));
  if(!file || file.access_hash !== String(input.access_hash)) throw new Error('Unknown sticker document');
  return file;
}

function copySticker(world, entry, item) {
  const {meta, bytes} = inputDocument(world, item.document);
  const {id, access_hash} = entry.set;
  return mediaOf(world).registerDocument({
    bytes,
    mimeType: meta.mime_type,
    attributes: meta.attributes.map((attribute) => attribute._ === 'documentAttributeSticker' ?
      {...attribute, alt: item.emoji, stickerset: {_: 'inputStickerSetID', id, access_hash}} : attribute)
  });
}

function owned(world, set) {
  const entry = stickersOf(world).getByInput(set);
  if(!entry?.creator) throw new Error('Sticker pack is not owned by this account');
  return entry;
}

function containing(world, sticker) {
  const {meta} = inputDocument(world, sticker);
  const attribute = meta.attributes.find((attr) => attr._ === 'documentAttributeSticker');
  const entry = owned(world, attribute.stickerset);
  const index = entry.documents.findIndex((doc) => doc.id === meta.id);
  if(index < 0) throw new Error('Sticker is not in this pack');
  return {entry, index};
}

function save(entry) {
  const {set, documents} = entry;
  set.count = documents.length;
  set.hash++;
  const packs = new Map();
  for(const doc of documents) {
    const {alt} = doc.attributes.find((attr) => attr._ === 'documentAttributeSticker');
    if(!packs.has(alt)) packs.set(alt, []);
    packs.get(alt).push(doc.id);
  }
  entry.packs = [...packs].map(([emoticon, ids]) => ({_: 'stickerPack', emoticon, documents: ids}));
  entry.keywords = entry.keywords.filter((item) => documents.some((doc) => doc.id === item.document_id));
  return {_: 'messages.stickerSet', set, documents, packs: entry.packs, keywords: entry.keywords};
}

function available(world, name) {
  return ![...stickersOf(world).sets.values()].some(({set}) => set.short_name.toLowerCase() === name.toLowerCase());
}

export default {
  'messages.getDocumentByHash'({sha256, size, mime_type}, {world}) {
    for(const {meta, bytes} of mediaOf(world).documents.values()) {
      if(meta.mime_type !== mime_type || bytes.length !== Number(size)) continue;
      const digest = createHash('sha256').update(bytes).digest();
      if(digest.every((byte, i) => byte === sha256[i])) return meta;
    }
    return {_: 'documentEmpty', id: 0};
  },
  'stickers.suggestShortName'({title}, {world}) {
    const base = title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    let name = base;
    for(let i = 1; !available(world, name); i++) name = base + i;
    return {_: 'stickers.suggestedShortName', short_name: name};
  },
  'stickers.checkShortName'({short_name}, {world}) {
    return available(world, short_name);
  },
  'stickers.createStickerSet'({title, short_name, stickers, user_id}, {world}) {
    if(user_id._ !== 'inputUserSelf' || !available(world, short_name)) throw new Error('Invalid pack owner or name');
    const entry = stickersOf(world).addSet({title, shortName: short_name, stickers: [], creator: true});
    entry.documents = stickers.map((item) => copySticker(world, entry, item));
    return save(entry);
  },
  'stickers.renameStickerSet'({stickerset, title}, {world}) {
    const entry = owned(world, stickerset);
    entry.set.title = title;
    return save(entry);
  },
  'stickers.addStickerToSet'({stickerset, sticker}, {world}) {
    const entry = owned(world, stickerset);
    entry.documents.push(copySticker(world, entry, sticker));
    return save(entry);
  },
  'stickers.changeStickerPosition'({sticker, position}, {world}) {
    const {entry, index} = containing(world, sticker);
    entry.documents.splice(position, 0, ...entry.documents.splice(index, 1));
    return save(entry);
  },
  'stickers.replaceSticker'({sticker, new_sticker}, {world}) {
    const {entry, index} = containing(world, sticker);
    entry.documents[index] = copySticker(world, entry, new_sticker);
    return save(entry);
  },
  'stickers.changeSticker'({sticker, emoji}, {world}) {
    const {entry, index} = containing(world, sticker);
    entry.documents[index].attributes.find((attr) => attr._ === 'documentAttributeSticker').alt = emoji;
    return save(entry);
  },
  'stickers.removeStickerFromSet'({sticker}, {world}) {
    const {entry, index} = containing(world, sticker);
    entry.documents.splice(index, 1);
    return save(entry);
  },
  'stickers.setStickerSetThumb'({stickerset, thumb}, {world}) {
    const entry = owned(world, stickerset);
    const file = inputDocument(world, thumb);
    entry.cover = file.meta;
    entry.set.thumbs = [{_: 'photoSize', type: 's', w: 100, h: 100, size: file.bytes.length}];
    entry.set.thumb_dc_id = file.meta.dc_id;
    entry.set.thumb_version = (entry.set.thumb_version || 0) + 1;
    return save(entry);
  },
  'stickers.deleteStickerSet'({stickerset}, {world}) {
    const store = stickersOf(world);
    const {set} = owned(world, stickerset);
    store.uninstallSet(stickerset);
    store.archivedIds.delete(set.id);
    return store.sets.delete(set.id);
  }
};
