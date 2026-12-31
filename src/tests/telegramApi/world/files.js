const DC_ID = 2;
const ONE_PIXEL_WEBP = 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';

export const fromBase64 = (data) => Uint8Array.from(atob(data), (char) => char.charCodeAt(0));

/** The files the server stores, addressed by id, access hash and file reference. */
export class Files {
  files = new Map();

  constructor(world) {
    this.world = world;
  }

  /** A `document` whose content is `bytes`. */
  document({mimeType, attributes, bytes}) {
    const id = this.files.size + 1;
    const document = {
      _: 'document',
      id,
      access_hash: id * 7919,
      file_reference: Uint8Array.from(`reference-${id}`, (char) => char.charCodeAt(0)),
      date: this.world.now,
      mime_type: mimeType,
      size: bytes.length,
      dc_id: DC_ID,
      attributes
    };
    this.files.set(id, {document, bytes});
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

  /** The bytes at `location`, checked as `upload.getFile` checks them. */
  read(location, error) {
    const file = this.files.get(Number(location.id));
    if(!file || String(file.document.access_hash) !== String(location.access_hash)) {
      throw error('FILE_ID_INVALID');
    }
    if(String(file.document.file_reference) !== String(location.file_reference)) {
      throw error('FILE_REFERENCE_INVALID');
    }

    return file.bytes;
  }
}
