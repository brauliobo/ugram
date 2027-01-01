import {mediaOf, storageFileTypeFor} from './media';

const DC_ID = 2;
const ONE_PIXEL_WEBP = 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
const encoder = new TextEncoder();
const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export const fromBase64 = (data) => Uint8Array.from(atob(data), (char) => char.charCodeAt(0));

/** The files the server stores, addressed by id, access hash and file reference. */
export class Files {
  files = new Map();
  photos = new Map();

  constructor(world) {
    this.world = world;
    this.customEmoji('5269590556232664327');
  }

  get media() {
    return mediaOf(this.world);
  }

  /** A `document` whose content is `bytes`. */
  document({mimeType, attributes, bytes}) {
    const id = this.files.size + 1;
    const document = {
      _: 'document',
      id,
      access_hash: id * 7919,
      file_reference: encoder.encode(`reference-${id}`),
      date: this.world.now,
      mime_type: mimeType,
      size: bytes.length,
      dc_id: DC_ID,
      attributes
    };
    this.files.set(String(id), {document, bytes, refVersion: 1, expiredRefs: new Set()});
    return document;
  }

  sticker(emoji) {
    return this.document({
      mimeType: 'image/webp',
      bytes: fromBase64(ONE_PIXEL_WEBP),
      attributes: [
        {_: 'documentAttributeImageSize', w: 512, h: 512},
        {_: 'documentAttributeSticker', pFlags: {}, alt: emoji, stickerset: {_: 'inputStickerSetEmpty'}}
      ]
    });
  }

  gif({w = 320, h = 240} = {}) {
    return this.document({
      mimeType: 'video/mp4',
      bytes: fromBase64(ONE_PIXEL_WEBP),
      attributes: [
        {_: 'documentAttributeVideo', pFlags: {nosound: true}, duration: 1, w, h},
        {_: 'documentAttributeAnimated'}
      ]
    });
  }

  customEmoji(id) {
    const key = String(id);
    const existing = this.files.get(key);
    if(existing) {
      return existing.document;
    }
    const bytes = fromBase64(ONE_PIXEL_WEBP);
    const document = {
      _: 'document',
      id,
      access_hash: '1',
      file_reference: encoder.encode(`reference-${key}`),
      date: this.world.now,
      mime_type: 'image/webp',
      size: bytes.length,
      dc_id: DC_ID,
      attributes: [
        {_: 'documentAttributeImageSize', w: 100, h: 100},
        {_: 'documentAttributeCustomEmoji', pFlags: {}, alt: '⭐', stickerset: {_: 'inputStickerSetEmpty'}}
      ]
    };
    this.files.set(key, {document, bytes, refVersion: 1, expiredRefs: new Set()});
    return document;
  }

  expire(target) {
    const id = target?.media?.document?.id ?? target?.media?.photo?.id ?? target?.id ?? target;
    const file = this.files.get(String(id));
    if(file) {
      file.expiredRefs.add(toHex(file.document.file_reference));
      file.refVersion += 1;
      file.document.file_reference = encoder.encode(`reference-${id}-v${file.refVersion}`);
      return file.document.file_reference;
    }
    return mediaOf(this.world).expire(target);
  }

  photo({bytes = fromBase64(ONE_PIXEL_WEBP)} = {}) {
    const id = this.files.size + this.photos.size + 1;
    this.photos.set(id, bytes);
    return {
      _: 'userProfilePhoto',
      pFlags: {},
      photo_id: id,
      dc_id: DC_ID
    };
  }

  /** The bytes and storage file type at `location`, checked as `upload.getFile` checks them. */
  readWithType(location, error, viewerId) {
    if(location._ === 'inputPeerPhotoFileLocation') {
      const bytes = this.photos.get(Number(location.photo_id));
      if(!bytes) {
        throw error('FILE_ID_INVALID');
      }
      return {bytes, fileType: storageFileTypeFor('image/webp')};
    }
    if(location._ === 'inputDocumentFileLocation') {
      const file = this.files.get(String(location.id));
      if(file) {
        if(String(file.document.access_hash) !== String(location.access_hash)) {
          throw error('FILE_ID_INVALID');
        }
        if(toHex(file.document.file_reference) !== toHex(location.file_reference)) {
          throw error(file.expiredRefs.has(toHex(location.file_reference)) ? 'FILE_REFERENCE_EXPIRED' : 'FILE_REFERENCE_INVALID');
        }
        return {bytes: file.bytes, fileType: storageFileTypeFor(file.document.mime_type)};
      }
    }

    return mediaOf(this.world).readWithType(location, error, viewerId);
  }

  /** The bytes at `location`, checked as `upload.getFile` checks them. */
  read(location, error, viewerId) {
    return this.readWithType(location, error, viewerId).bytes;
  }
}
