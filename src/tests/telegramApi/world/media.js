import {paymentsWorld} from './payments';
import {webPagesOf} from './richText';
import {peerUser} from './entities.js';
import {
  makeDocumentBytes,
  makeJpeg,
  makeMp3,
  makeMp4,
  makeOggOpus,
  makeStrippedThumb,
  makeWebp,
  sniffImageDimensions
} from './mediaBytes.js';

const DC_ID = 2;
const KB = 1024;
const MAX_UPLOAD_PART_SIZE = 512 * KB;
const MAX_UPLOAD_PARTS = 4000;
const encoder = new TextEncoder();
const MEDIA_STORE = Symbol.for('ugram.mediaStore');

const toRefBytes = (text) => encoder.encode(text);
const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const peerOf = (target) => target?.peer ?? (target?._ ? target : peerUser(userIdOf(target)));
const userIdOf = (actor) => typeof actor === 'object' ? actor.id : actor;

const FILE_TYPE_BY_MIME = {
  'image/jpeg': 'storage.fileJpeg',
  'image/png': 'storage.filePng',
  'image/webp': 'storage.fileWebp',
  'image/gif': 'storage.fileGif',
  'video/mp4': 'storage.fileMp4',
  'video/quicktime': 'storage.fileMov',
  'audio/mpeg': 'storage.fileMp3',
  'application/pdf': 'storage.filePdf'
};

export function storageFileTypeFor(mimeType) {
  return {_: FILE_TYPE_BY_MIME[mimeType] ?? 'storage.fileUnknown'};
}

function buildThumbs({width = 160, height = 120, thumb = true, stripped = true, thumbBytes} = {}) {
  const thumbs = [];
  const bytesByType = new Map();
  if(stripped) {
    thumbs.push({_: 'photoStrippedSize', type: 'i', bytes: makeStrippedThumb(Math.min(width, 32), Math.min(height, 32))});
  }
  if(thumb) {
    const tw = Math.max(16, Math.min(90, width));
    const th = Math.max(16, Math.min(90, height));
    const bytes = thumbBytes ?? makeJpeg({width: tw, height: th});
    bytesByType.set('m', bytes);
    thumbs.push({_: 'photoSize', type: 'm', w: tw, h: th, size: bytes.length});
  }
  return {thumbs, bytesByType};
}

/**
 * Media files, photos, documents, uploads and file-reference expiry for one `World`.
 */
export class MediaStore {
  photos = new Map();
  documents = new Map();
  uploads = new Map();
  completedUploads = [];
  nextId = 100001;

  constructor(world) {
    this.world = world;
  }

  newRef(id, version = 1) {
    return toRefBytes(`ref-${id}-v${version}`);
  }

  registerPhoto({width = 160, height = 120, thumb = true, thumbWidth, thumbHeight, stripped = true, minBytes = 0, bytes, smallBytes, videoBytes, videoStartTs = 0, date} = {}) {
    const id = String(this.nextId++);
    const access_hash = String(Number(id) * 7919);
    const file_reference = this.newRef(id, 1);
    const fullBytes = bytes ?? makeJpeg({width, height, minBytes});
    const bytesByType = new Map([['x', fullBytes]]);
    const sizes = [];

    if(stripped) {
      sizes.push({_: 'photoStrippedSize', type: 'i', bytes: makeStrippedThumb(Math.min(width, 32), Math.min(height, 32))});
    }
    if(thumb) {
      const tw = thumbWidth ?? Math.max(16, Math.min(320, Math.round(width / 2)));
      const th = thumbHeight ?? Math.max(16, Math.min(320, Math.round(height / 2)));
      const tBytes = smallBytes ?? makeJpeg({width: tw, height: th});
      bytesByType.set('m', tBytes);
      bytesByType.set('a', tBytes);
      sizes.push({_: 'photoSize', type: 'm', w: tw, h: th, size: tBytes.length});
    }
    bytesByType.set('c', fullBytes);
    sizes.push({_: 'photoSize', type: 'x', w: width, h: height, size: fullBytes.length});

    let video_sizes;
    if(videoBytes) {
      const vBytes = videoBytes === true ? makeMp4({width, height, duration: 2}) : videoBytes;
      bytesByType.set('u', vBytes);
      bytesByType.set('p', vBytes);
      video_sizes = [
        {_: 'videoSize', pFlags: {}, type: 'p', w: width, h: height, size: vBytes.length, video_start_ts: videoStartTs},
        {_: 'videoSize', pFlags: {}, type: 'u', w: width, h: height, size: vBytes.length, video_start_ts: videoStartTs}
      ];
    }

    const meta = {
      _: 'photo',
      pFlags: {},
      id,
      access_hash,
      file_reference,
      date: date ?? this.world.now,
      sizes,
      ...(video_sizes && {video_sizes}),
      dc_id: DC_ID
    };

    this.photos.set(id, {
      kind: 'photo',
      id,
      access_hash,
      file_reference,
      refVersion: 1,
      expiredRefs: new Set(),
      bytesByType,
      mimeType: 'image/jpeg',
      meta
    });
    return meta;
  }

  registerDocument({mimeType = 'application/octet-stream', attributes = [], bytes, width = 160, height = 120, thumb = false, stripped = false, thumbBytes, date} = {}) {
    const id = String(this.nextId++);
    const access_hash = String(Number(id) * 7919);
    const file_reference = this.newRef(id, 1);
    const data = bytes ?? new Uint8Array(0);
    const {thumbs, bytesByType} = buildThumbs({width, height, thumb, stripped, thumbBytes});

    const meta = {
      _: 'document',
      pFlags: {},
      id,
      access_hash,
      file_reference,
      date: date ?? this.world.now,
      mime_type: mimeType,
      size: data.length,
      ...(thumbs.length && {thumbs}),
      dc_id: DC_ID,
      attributes
    };

    this.documents.set(id, {
      kind: 'document',
      id,
      access_hash,
      file_reference,
      refVersion: 1,
      expiredRefs: new Set(),
      bytes: data,
      thumbsByType: bytesByType,
      mimeType,
      meta
    });
    return meta;
  }

  photo(options = {}) {
    return this.registerPhoto(options);
  }

  video({width = 160, height = 120, duration = 2, frames = 2, minBytes = 0, fileName = 'video.mp4', thumb = true, stripped = true, nosound = false, supportsStreaming = true, bytes} = {}) {
    const data = bytes ?? makeMp4({width, height, duration, frames, minBytes});
    return this.registerDocument({
      mimeType: 'video/mp4',
      bytes: data,
      width,
      height,
      thumb,
      stripped,
      attributes: [
        {
          _: 'documentAttributeVideo',
          pFlags: {...(supportsStreaming && {supports_streaming: true}), ...(nosound && {nosound: true})},
          duration,
          w: width,
          h: height
        },
        {_: 'documentAttributeFilename', file_name: fileName}
      ]
    });
  }

  gif({width = 160, height = 120, duration = 1, frames = 2, minBytes = 0, fileName = 'animation.mp4', thumb = true, stripped = true, bytes} = {}) {
    const data = bytes ?? makeMp4({width, height, duration, frames, minBytes});
    return this.registerDocument({
      mimeType: 'video/mp4',
      bytes: data,
      width,
      height,
      thumb,
      stripped,
      attributes: [
        {_: 'documentAttributeVideo', pFlags: {supports_streaming: true, nosound: true}, duration, w: width, h: height},
        {_: 'documentAttributeAnimated'},
        {_: 'documentAttributeFilename', file_name: fileName}
      ]
    });
  }

  voice({duration = 1, minBytes = 0, waveform = new Uint8Array([0, 64, 128, 255, 128, 64, 0]), bytes} = {}) {
    const data = bytes ?? makeOggOpus({duration, minBytes});
    return this.registerDocument({
      mimeType: 'audio/ogg',
      bytes: data,
      attributes: [
        {_: 'documentAttributeAudio', pFlags: {voice: true}, duration, waveform}
      ]
    });
  }

  roundVideo({width = 240, height = 240, duration = 2, frames = 2, minBytes = 0, thumb = true, stripped = true, bytes} = {}) {
    const data = bytes ?? makeMp4({width, height, duration, frames, minBytes});
    return this.registerDocument({
      mimeType: 'video/mp4',
      bytes: data,
      width,
      height,
      thumb,
      stripped,
      attributes: [
        {_: 'documentAttributeVideo', pFlags: {round_message: true, supports_streaming: true}, duration, w: width, h: height}
      ]
    });
  }

  audio({duration = 2, title = 'Track', performer = 'Artist', fileName = 'track.mp3', minBytes = 0, thumb = false, stripped = false, bytes} = {}) {
    const data = bytes ?? makeMp3({duration, minBytes});
    return this.registerDocument({
      mimeType: 'audio/mpeg',
      bytes: data,
      width: 90,
      height: 90,
      thumb,
      stripped,
      attributes: [
        {_: 'documentAttributeAudio', pFlags: {}, duration, title, performer},
        {_: 'documentAttributeFilename', file_name: fileName}
      ]
    });
  }

  document({fileName = 'file.txt', mimeType = 'text/plain', text = 'Sample document', minBytes = 0, thumb = false, stripped = false, bytes} = {}) {
    const data = bytes ?? makeDocumentBytes({text, minBytes});
    return this.registerDocument({
      mimeType,
      bytes: data,
      thumb,
      stripped,
      attributes: [{_: 'documentAttributeFilename', file_name: fileName}]
    });
  }

  avatar({width = 160, height = 160, stripped = true, animated = false, videoStartTs = 0, minBytes = 0, bytes, smallBytes} = {}) {
    return this.registerPhoto({
      width,
      height,
      thumb: true,
      stripped,
      minBytes,
      bytes,
      smallBytes,
      videoBytes: animated,
      videoStartTs
    });
  }

  setUserPhoto(user, options = {}) {
    const photo = options._ === 'photo' ? options : this.avatar(options);
    user.photos ??= [];
    user.photos.unshift(photo);
    user.photo = photo;
    return photo;
  }

  setChatPhoto(chat, options = {}) {
    const photo = options._ === 'photo' ? options : this.avatar(options);
    chat.photo = photo;
    return photo;
  }

  addPinnedGift(user, {title = 'Rose', model = 'Rose', pattern = 'Petals', backdrop = 'Night'} = {}) {
    const sticker = this.registerDocument({
      mimeType: 'image/webp',
      bytes: makeWebp(),
      attributes: [
        {_: 'documentAttributeImageSize', w: 512, h: 512},
        {_: 'documentAttributeSticker', pFlags: {}, alt: '🌹', stickerset: {_: 'inputStickerSetEmpty'}}
      ]
    });
    const id = String(this.nextId++);
    const saved = {
      _: 'savedStarGift',
      pFlags: {pinned_to_top: true},
      date: this.world.now,
      msg_id: Number(id),
      saved_id: id,
      gift: {
        _: 'starGiftUnique',
        pFlags: {},
        id,
        gift_id: id,
        title,
        slug: `${title}-${id}`,
        num: 1,
        owner_id: peerUser(user.id),
        attributes: [
          {_: 'starGiftAttributeModel', pFlags: {}, name: model, document: sticker, rarity: {_: 'starGiftAttributeRarity', permille: 10}},
          {_: 'starGiftAttributePattern', name: pattern, document: sticker, rarity: {_: 'starGiftAttributeRarity', permille: 10}},
          {
            _: 'starGiftAttributeBackdrop',
            name: backdrop,
            backdrop_id: 1,
            center_color: 0x112233,
            edge_color: 0x334455,
            pattern_color: 0x556677,
            text_color: 0xffffff,
            rarity: {_: 'starGiftAttributeRarity', permille: 10}
          }
        ],
        availability_issued: 100,
        availability_total: 1000
      }
    };
    user.savedGifts ??= [];
    user.savedGifts.push(saved);
    return saved;
  }

  userProfilePhotoView(photo) {
    if(!photo) {
      return;
    }
    const stripped = photo.sizes?.find((s) => s._ === 'photoStrippedSize');
    const hasVideo = !!photo.video_sizes?.length;
    return {
      _: 'userProfilePhoto',
      pFlags: {...(hasVideo && {has_video: true})},
      photo_id: photo.id,
      ...(stripped && {stripped_thumb: stripped.bytes}),
      dc_id: photo.dc_id
    };
  }

  /** Invalidates the current `file_reference` of a photo, document, or message's media so the next request fails with `FILE_REFERENCE_EXPIRED` until refreshed. */
  expire(target) {
    const id = target?.media?.photo?.id ?? target?.media?.document?.id ?? target?.id ?? target;
    const record = this.photos.get(String(id)) ?? this.documents.get(String(id));
    if(!record) {
      throw new Error(`Unknown media id to expire: ${String(id)}`);
    }
    record.expiredRefs.add(toHex(record.file_reference));
    record.refVersion += 1;
    record.file_reference = this.newRef(record.id, record.refVersion);
    record.meta.file_reference = record.file_reference;
    return record.file_reference;
  }

  checkReference(record, provided, error) {
    if(toHex(record.file_reference) === toHex(provided)) {
      return;
    }
    if(record.expiredRefs.has(toHex(provided))) {
      throw error('FILE_REFERENCE_EXPIRED');
    }
    throw error('FILE_REFERENCE_INVALID');
  }

  readWithType(location, error, viewerId) {
    if(location._ === 'inputPhotoFileLocation') {
      const record = this.photos.get(String(location.id));
      if(!record || String(record.access_hash) !== String(location.access_hash)) {
        throw error('FILE_ID_INVALID');
      }
      this.checkReference(record, location.file_reference, error);
      const bytes = record.bytesByType.get(location.thumb_size);
      if(!bytes) {
        throw error('LOCATION_INVALID');
      }
      const isVideo = record.meta.video_sizes?.some((s) => s.type === location.thumb_size);
      return {bytes, fileType: storageFileTypeFor(isVideo ? 'video/mp4' : 'image/jpeg')};
    }

    if(location._ === 'inputDocumentFileLocation') {
      const record = this.documents.get(String(location.id));
      if(!record || String(record.access_hash) !== String(location.access_hash)) {
        throw error('FILE_ID_INVALID');
      }
      this.checkReference(record, location.file_reference, error);
      if(location.thumb_size) {
        const thumbBytes = record.thumbsByType.get(location.thumb_size);
        if(!thumbBytes) {
          throw error('LOCATION_INVALID');
        }
        return {bytes: thumbBytes, fileType: storageFileTypeFor('image/jpeg')};
      }
      return {bytes: record.bytes, fileType: storageFileTypeFor(record.mimeType)};
    }

    if(location._ === 'inputPeerPhotoFileLocation') {
      this.world.peerFromInput(viewerId ?? [...this.world.users.keys()][0], location.peer, error);
      const record = this.photos.get(String(location.photo_id));
      if(!record) {
        throw error('FILE_ID_INVALID');
      }
      const wantBig = !!location.pFlags?.big;
      const bytes = (wantBig ? record.bytesByType.get('c') : record.bytesByType.get('a')) ??
        record.bytesByType.get('x') ??
        record.bytesByType.get('m');
      if(!bytes) {
        throw error('LOCATION_INVALID');
      }
      return {bytes, fileType: storageFileTypeFor('image/jpeg')};
    }

    throw error('LOCATION_INVALID');
  }

  read(location, error) {
    return this.readWithType(location, error).bytes;
  }

  /** Stores one uploaded part, enforcing part bounds, consistency and size limits. */
  savePart({userId, fileId, partIndex, totalParts, big, bytes}, error) {
    if(!Number.isInteger(partIndex) || partIndex < 0 || partIndex >= MAX_UPLOAD_PARTS) {
      throw error('FILE_PART_INVALID');
    }
    if(big) {
      if(!Number.isInteger(totalParts) || totalParts <= 0 || totalParts > MAX_UPLOAD_PARTS) {
        throw error('FILE_PART_TOTAL_INVALID');
      }
      if(partIndex >= totalParts) {
        throw error('FILE_PART_INVALID');
      }
    }
    if(!bytes || bytes.length === 0) {
      throw error('FILE_PART_EMPTY');
    }
    if(bytes.length > MAX_UPLOAD_PART_SIZE) {
      throw error('FILE_PART_TOO_BIG');
    }

    const key = `${userId}:${String(fileId)}`;
    let upload = this.uploads.get(key);
    if(!upload) {
      upload = {
        fileId: String(fileId),
        big: !!big,
        totalParts: big ? totalParts : undefined,
        parts: new Map(),
        arrivalOrder: [],
        partSize: undefined
      };
      this.uploads.set(key, upload);
    } else {
      if(upload.big !== !!big) {
        throw error('FILE_PARTS_INVALID');
      }
      if(big && upload.totalParts !== totalParts) {
        throw error('FILE_PART_TOTAL_INVALID');
      }
    }

    const isKnownNonFinal = big && partIndex < totalParts - 1;
    if(isKnownNonFinal && bytes.length % KB !== 0) {
      throw error('FILE_PART_SIZE_INVALID');
    }
    if(isKnownNonFinal) {
      if(upload.partSize !== undefined && bytes.length !== upload.partSize) {
        throw error('FILE_PART_SIZE_INVALID');
      }
      upload.partSize = bytes.length;
    }

    upload.parts.set(partIndex, bytes.slice());
    upload.arrivalOrder.push(partIndex);
    return true;
  }

  /** Assembles uploaded parts in strict `0..parts-1` order and validates part completeness and sizes. */
  assembleUpload(userId, inputFile, error) {
    const isBig = inputFile?._ === 'inputFileBig';
    if(!isBig && inputFile?._ !== 'inputFile') {
      throw error('FILE_PARTS_INVALID');
    }
    const key = `${userId}:${String(inputFile.id)}`;
    const upload = this.uploads.get(key);
    if(!upload || upload.big !== isBig) {
      throw error('FILE_PARTS_INVALID');
    }
    const {parts} = inputFile;
    if(!Number.isInteger(parts) || parts <= 0 || parts > MAX_UPLOAD_PARTS) {
      throw error('FILE_PARTS_INVALID');
    }
    if(isBig && upload.totalParts !== parts) {
      throw error('FILE_PART_TOTAL_INVALID');
    }

    const ordered = [];
    let partSize;
    let totalBytes = 0;
    for(let i = 0; i < parts; i++) {
      const chunk = upload.parts.get(i);
      if(!chunk) {
        throw error('FILE_PART_MISSING');
      }
      if(i < parts - 1) {
        if(chunk.length % KB !== 0 || chunk.length > MAX_UPLOAD_PART_SIZE) {
          throw error('FILE_PART_SIZE_INVALID');
        }
        if(partSize === undefined) {
          partSize = chunk.length;
        } else if(chunk.length !== partSize) {
          throw error('FILE_PART_SIZE_INVALID');
        }
      } else if(partSize !== undefined && chunk.length > partSize) {
        throw error('FILE_PART_SIZE_INVALID');
      }
      ordered.push(chunk);
      totalBytes += chunk.length;
    }
    if(upload.parts.size !== parts) {
      throw error('FILE_PARTS_INVALID');
    }

    const out = new Uint8Array(totalBytes);
    let offset = 0;
    for(const chunk of ordered) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    this.uploads.delete(key);
    this.completedUploads.push({
      fileId: upload.fileId,
      big: upload.big,
      parts,
      name: inputFile.name,
      totalBytes,
      partSizes: ordered.map((c) => c.length),
      arrivalOrder: upload.arrivalOrder
    });
    return out;
  }

  /** Converts a TL `InputMedia` into a stored `MessageMedia` on the server. */
  materializeInputMedia(userId, inputMedia, error) {
    const pFlags = inputMedia?.pFlags || {};
    switch(inputMedia?._) {
      case 'inputMediaStakeDice': {
        const game = this.world.users.get(userId).diceGame;
        if(inputMedia.game_hash !== game.game_hash) throw new Error('Unknown dice round');
        const stake = inputMedia.ton_amount;
        const value = 1 + inputMedia.client_seed[0] % 6;
        const reward = Math.floor(stake * game.params[value - 1] / 1000);
        paymentsWorld(this.world).creditTon(userId, reward - stake);
        game.prev_stake = stake;
        game.current_streak = value === 6 ? (game.current_streak + 1) % 3 : 0;
        if(game.plays_left !== undefined) game.plays_left--;
        return {
          _: 'messageMediaDice', pFlags: {}, emoticon: '🎲', value,
          game_outcome: {
            _: 'messages.emojiGameOutcome', seed: inputMedia.client_seed, stake_ton_amount: stake, ton_amount: reward
          }
        };
      }
      case 'inputMediaDice':
        return {_: 'messageMediaDice', pFlags: {}, emoticon: inputMedia.emoticon, value: 1 + this.world.nextUid++ % 6};
      case 'inputMediaWebPage': {
        const webpage = webPagesOf(this.world).get(inputMedia.url);
        if(!webpage) throw error('MEDIA_INVALID');
        const {force_large_media, force_small_media} = pFlags;
        return {_: 'messageMediaWebPage', pFlags: {force_large_media, force_small_media}, webpage};
      }
      case 'inputMediaPaidMedia': {
        return {
          _: 'messageMediaPaidMedia',
          stars_amount: inputMedia.stars_amount,
          extended_media: inputMedia.extended_media.map((item) => ({
            _: 'messageExtendedMedia',
            media: this.materializeInputMedia(userId, item, error)
          }))
        };
      }
      case 'inputMediaUploadedPhoto': {
        const bytes = this.assembleUpload(userId, inputMedia.file, error);
        const dims = sniffImageDimensions(bytes) ?? {w: 160, h: 120};
        const photo = this.registerPhoto({width: dims.w, height: dims.h, bytes, thumb: true, stripped: true});
        return {
          _: 'messageMediaPhoto',
          pFlags: {...(pFlags.spoiler && {spoiler: true})},
          photo
        };
      }
      case 'inputMediaStory': {
        const peer = this.world.peerFromInput(userId, inputMedia.peer, error);
        const {record} = this.world.stories.store(peer);
        const story = record.stories.find(item => item.id === inputMedia.id);
        if(!story?.pFlags.public || story.pFlags.noforwards) throw error('MEDIA_INVALID');
        return {_: 'messageMediaStory', pFlags: {}, peer, id: story.id};
      }
      case 'inputMediaPhoto': {
        const record = this.photos.get(String(inputMedia.id?.id));
        if(!record || String(record.access_hash) !== String(inputMedia.id?.access_hash)) {
          throw error('MEDIA_INVALID');
        }
        this.checkReference(record, inputMedia.id.file_reference, error);
        return {
          _: 'messageMediaPhoto',
          pFlags: {...(pFlags.spoiler && {spoiler: true})},
          photo: record.meta
        };
      }
      case 'inputMediaUploadedDocument': {
        const bytes = this.assembleUpload(userId, inputMedia.file, error);
        const thumbBytes = inputMedia.thumb ? this.assembleUpload(userId, inputMedia.thumb, error) : undefined;
        const attrs = inputMedia.attributes || [];
        const videoAttr = attrs.find((a) => a._ === 'documentAttributeVideo');
        const audioAttr = attrs.find((a) => a._ === 'documentAttributeAudio');
        const imgAttr = attrs.find((a) => a._ === 'documentAttributeImageSize');
        const dims = sniffImageDimensions(thumbBytes) ?? sniffImageDimensions(bytes);
        const width = videoAttr?.w || imgAttr?.w || dims?.w || 160;
        const height = videoAttr?.h || imgAttr?.h || dims?.h || 120;
        const doc = this.registerDocument({
          mimeType: inputMedia.mime_type || 'application/octet-stream',
          attributes: attrs,
          bytes,
          width,
          height,
          thumb: !!thumbBytes,
          stripped: !!thumbBytes,
          thumbBytes
        });
        const isRound = !!videoAttr?.pFlags?.round_message;
        const isVoice = !!audioAttr?.pFlags?.voice;
        const isVideo = !!videoAttr && !isRound && !attrs.some((a) => a._ === 'documentAttributeAnimated');
        return {
          _: 'messageMediaDocument',
          pFlags: {
            ...(pFlags.spoiler && {spoiler: true}),
            ...(isVideo && {video: true}),
            ...(isRound && {round: true}),
            ...(isVoice && {voice: true})
          },
          document: doc
        };
      }
      case 'inputMediaDocument': {
        const record = this.documents.get(String(inputMedia.id?.id));
        if(!record || String(record.access_hash) !== String(inputMedia.id?.access_hash)) {
          throw error('MEDIA_INVALID');
        }
        this.checkReference(record, inputMedia.id.file_reference, error);
        const attrs = record.meta.attributes || [];
        const videoAttr = attrs.find((a) => a._ === 'documentAttributeVideo');
        const audioAttr = attrs.find((a) => a._ === 'documentAttributeAudio');
        const isRound = !!videoAttr?.pFlags?.round_message;
        const isVoice = !!audioAttr?.pFlags?.voice;
        const isVideo = !!videoAttr && !isRound && !attrs.some((a) => a._ === 'documentAttributeAnimated');
        return {
          _: 'messageMediaDocument',
          pFlags: {
            ...(pFlags.spoiler && {spoiler: true}),
            ...(isVideo && {video: true}),
            ...(isRound && {round: true}),
            ...(isVoice && {voice: true})
          },
          document: record.meta
        };
      }
      case 'inputMediaContact': {
        const matchedUser = this.world.userByPhone(inputMedia.phone_number);
        return {
          _: 'messageMediaContact',
          phone_number: inputMedia.phone_number,
          first_name: inputMedia.first_name,
          last_name: inputMedia.last_name,
          vcard: inputMedia.vcard || '',
          user_id: matchedUser ? matchedUser.id : 0
        };
      }
      default:
        throw error('MEDIA_INVALID');
    }
  }

  sendPhoto(from, target, {caption = '', entities, spoiler = false, replyTo, topicId, groupedId, ...photoOpts} = {}) {
    const photo = photoOpts._ === 'photo' ? photoOpts : this.photo(photoOpts);
    const media = {_: 'messageMediaPhoto', pFlags: {...(spoiler && {spoiler: true})}, photo};
    return this.world.send(userIdOf(from), peerOf(target), {text: caption, entities, media, replyTo, topicId, groupedId});
  }

  sendVideo(from, target, {caption = '', entities, spoiler = false, replyTo, topicId, groupedId, ...videoOpts} = {}) {
    const document = videoOpts._ === 'document' ? videoOpts : this.video(videoOpts);
    const media = {_: 'messageMediaDocument', pFlags: {video: true, ...(spoiler && {spoiler: true})}, document};
    return this.world.send(userIdOf(from), peerOf(target), {text: caption, entities, media, replyTo, topicId, groupedId});
  }

  sendGif(from, target, {caption = '', entities, spoiler = false, replyTo, topicId, ...gifOpts} = {}) {
    const document = gifOpts._ === 'document' ? gifOpts : this.gif(gifOpts);
    const media = {_: 'messageMediaDocument', pFlags: {...(spoiler && {spoiler: true})}, document};
    return this.world.send(userIdOf(from), peerOf(target), {text: caption, entities, media, replyTo, topicId});
  }

  sendVoice(from, target, {caption = '', entities, mediaUnread = true, replyTo, topicId, ...voiceOpts} = {}) {
    const document = voiceOpts._ === 'document' ? voiceOpts : this.voice(voiceOpts);
    const media = {_: 'messageMediaDocument', pFlags: {voice: true}, document};
    const sent = this.world.send(userIdOf(from), peerOf(target), {text: caption, entities, media, replyTo, topicId});
    if(mediaUnread) {
      this.markMediaUnread(sent);
    }
    return sent;
  }

  sendRoundVideo(from, target, {mediaUnread = true, replyTo, topicId, ...roundOpts} = {}) {
    const document = roundOpts._ === 'document' ? roundOpts : this.roundVideo(roundOpts);
    const media = {_: 'messageMediaDocument', pFlags: {round: true}, document};
    const sent = this.world.send(userIdOf(from), peerOf(target), {media, replyTo, topicId});
    if(mediaUnread) {
      this.markMediaUnread(sent);
    }
    return sent;
  }

  sendAudio(from, target, {caption = '', entities, replyTo, topicId, ...audioOpts} = {}) {
    const document = audioOpts._ === 'document' ? audioOpts : this.audio(audioOpts);
    const media = {_: 'messageMediaDocument', pFlags: {}, document};
    return this.world.send(userIdOf(from), peerOf(target), {text: caption, entities, media, replyTo, topicId});
  }

  sendDocument(from, target, {caption = '', entities, replyTo, topicId, ...docOpts} = {}) {
    const document = docOpts._ === 'document' ? docOpts : this.document(docOpts);
    const media = {_: 'messageMediaDocument', pFlags: {}, document};
    return this.world.send(userIdOf(from), peerOf(target), {text: caption, entities, media, replyTo, topicId});
  }

  sendAlbum(from, target, items, {caption = '', entities, replyTo, topicId} = {}) {
    const groupedId = String(this.world.nextUid++);
    return items.map((item, idx) => {
      const kind = item.kind ?? (item.video ? 'video' : 'photo');
      const itemCaption = item.caption ?? (idx === 0 ? caption : '');
      const itemEntities = item.entities ?? (idx === 0 ? entities : undefined);
      const opts = {...item, caption: itemCaption, entities: itemEntities, replyTo, topicId, groupedId};
      return kind === 'video' ? this.sendVideo(from, target, opts) : this.sendPhoto(from, target, opts);
    });
  }

  markMediaUnread(sent) {
    if(!sent?.message) {
      return;
    }
    for(const account of this.world.accounts.values()) {
      for(const message of account.messages) {
        if(message.uid === sent.message.uid) {
          message.mediaUnread = true;
        }
      }
    }
  }
}

export function mediaOf(world) {
  return (world[MEDIA_STORE] ??= new MediaStore(world));
}

export {makeDocumentBytes, makeJpeg, makeMp3, makeMp4, makeOggOpus, makeStrippedThumb, makeWebp};
