import canVideoBeAnimated from '@appManagers/utils/docs/canVideoBeAnimated';
import {
  DocumentKind,
  ExtendedMediaKind,
  FileLocationKind,
  MediaKind,
  PhotoSizeKind,
  WebPageAttributeKind,
  WebPageKind
} from '@backend/model/kinds.js';
import getAttachMenuBotIcon from '@appManagers/utils/attachMenuBots/getAttachMenuBotIcon';
import getDocumentDownloadOptions from '@appManagers/utils/docs/getDocumentDownloadOptions';
import getPhotoDownloadOptions from '@appManagers/utils/photos/getPhotoDownloadOptions';
import {makeMessageMediaInputForSuggestedPost} from '@appManagers/utils/messages/makeMessageMediaInput';
import getDocumentURL from '@appManagers/utils/docs/getDocumentURL';
import getDownloadMediaDetails from '@appManagers/utils/download/getDownloadMediaDetails';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import chooseProfileVideoSize from '@appManagers/utils/photos/chooseProfileVideoSize';
import generatePhotoForExtendedMediaPreview from '@appManagers/utils/photos/generatePhotoForExtendedMediaPreview';
import getStickerEffectThumb from '@appManagers/utils/stickers/getStickerEffectThumb';
import isWebDocument from '@appManagers/utils/webDocs/isWebDocument';
import isWebFileLocation from '@appManagers/utils/webFiles/isWebFileLocation';

const MEDIA_KIND_MAP = Object.freeze({
  messageMediaPhoto: MediaKind.PHOTO,
  messageMediaPhotoExternal: MediaKind.PHOTO_EXTERNAL,
  messageMediaDocument: MediaKind.DOCUMENT,
  messageMediaDocumentExternal: MediaKind.DOCUMENT_EXTERNAL,
  messageMediaWebPage: MediaKind.WEB_PAGE,
  messageMediaPoll: MediaKind.POLL,
  messageMediaContact: MediaKind.CONTACT,
  messageMediaGeo: MediaKind.GEO,
  messageMediaGeoLive: MediaKind.GEO_LIVE,
  messageMediaVenue: MediaKind.VENUE,
  messageMediaGame: MediaKind.GAME,
  messageMediaInvoice: MediaKind.INVOICE,
  messageMediaDice: MediaKind.DICE,
  messageMediaStory: MediaKind.STORY,
  messageMediaGiveaway: MediaKind.GIVEAWAY,
  messageMediaGiveawayResults: MediaKind.GIVEAWAY_RESULTS,
  messageMediaPaidMedia: MediaKind.PAID_MEDIA,
  messageMediaToDo: MediaKind.TODO,
  messageMediaCall: MediaKind.CALL,
  messageMediaEmpty: MediaKind.EMPTY,
  messageMediaUnsupported: MediaKind.UNSUPPORTED
});

const WEBPAGE_KIND_MAP = Object.freeze({
  webPage: WebPageKind.LOADED,
  webPageEmpty: WebPageKind.EMPTY,
  webPagePending: WebPageKind.PENDING,
  webPageNotModified: WebPageKind.NOT_MODIFIED
});

const WEBPAGE_ATTR_KIND_MAP = Object.freeze({
  webPageAttributeStickerSet: WebPageAttributeKind.STICKER_SET,
  webPageAttributeStory: WebPageAttributeKind.STORY,
  webPageAttributeStarGiftCollection: WebPageAttributeKind.GIFT_COLLECTION,
  webPageAttributeUniqueStarGift: WebPageAttributeKind.UNIQUE_GIFT
});

const PHOTO_SIZE_KIND_MAP = Object.freeze({
  photoSize: PhotoSizeKind.SIZE,
  photoSizeProgressive: PhotoSizeKind.PROGRESSIVE,
  photoStrippedSize: PhotoSizeKind.STRIPPED,
  photoPathSize: PhotoSizeKind.PATH,
  videoSize: PhotoSizeKind.VIDEO,
  photoSizeEmpty: PhotoSizeKind.EMPTY
});

const FILE_LOCATION_KIND_MAP = Object.freeze({
  inputDocumentFileLocation: FileLocationKind.DOCUMENT,
  inputPhotoFileLocation: FileLocationKind.PHOTO,
  inputPeerPhotoFileLocation: FileLocationKind.PEER_PHOTO,
  inputStickerSetThumb: FileLocationKind.STICKER_SET_THUMB,
  inputWebFileLocation: FileLocationKind.WEB_FILE,
  inputWebFileGeoPointLocation: FileLocationKind.WEB_GEO_POINT,
  inputFileLocation: FileLocationKind.GENERIC
});

const EXTENDED_MEDIA_KIND_MAP = Object.freeze({
  messageExtendedMediaPreview: ExtendedMediaKind.PREVIEW,
  messageExtendedMedia: ExtendedMediaKind.FULL
});

function truncateText(raw, maxLen = 60) {
  if(typeof raw !== 'string') return '';
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if(!normalized) return '';
  if(normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

function findDocumentAttribute(doc, type) {
  const attrs = doc?.attributes;
  if(!attrs) return undefined;
  for(let i = 0; i < attrs.length; ++i) {
    if(attrs[i]?._ === type) return attrs[i];
  }
  return undefined;
}

function kind(media) {
  if(!media) return MediaKind.EMPTY;
  return MEDIA_KIND_MAP[media._] || MediaKind.EMPTY;
}

function documentKind(docOrMedia) {
  const doc = docOrMedia?._ === 'messageMediaDocument' ? docOrMedia.document : docOrMedia;
  if(!doc || doc._ !== 'document') return DocumentKind.EMPTY;
  const attrs = doc.attributes;
  if(attrs) {
    let hasSticker = false;
    let hasAnimated = false;
    let videoKind = null;
    let audioKind = null;
    for(let i = 0; i < attrs.length; ++i) {
      const attr = attrs[i];
      if(!attr) continue;
      if(attr._ === 'documentAttributeCustomEmoji') return DocumentKind.CUSTOM_EMOJI;
      if(attr._ === 'documentAttributeSticker') hasSticker = true;
      else if(attr._ === 'documentAttributeAnimated') hasAnimated = true;
      else if(attr._ === 'documentAttributeVideo') {
        videoKind = attr.pFlags?.round_message ? DocumentKind.ROUND_VIDEO : DocumentKind.VIDEO;
      } else if(attr._ === 'documentAttributeAudio') {
        audioKind = attr.pFlags?.voice ? DocumentKind.VOICE : DocumentKind.AUDIO;
      }
    }
    if(hasSticker) return DocumentKind.STICKER;
    if(hasAnimated) return DocumentKind.ANIMATED;
    if(videoKind) return videoKind;
    if(audioKind) return audioKind;
  }
  return DocumentKind.FILE;
}

function fileName(docOrMedia) {
  const doc = docOrMedia?._ === 'messageMediaDocument' ? docOrMedia.document : docOrMedia;
  return findDocumentAttribute(doc, 'documentAttributeFilename')?.file_name;
}

function duration(docOrMedia) {
  const doc = docOrMedia?._ === 'messageMediaDocument' ? docOrMedia.document : docOrMedia;
  if(!doc) return undefined;
  if(doc.duration !== undefined) return doc.duration;
  const attrs = doc.attributes;
  if(!attrs) return undefined;
  for(let i = 0; i < attrs.length; ++i) {
    const attr = attrs[i];
    if(attr?._ === 'documentAttributeVideo' || attr?._ === 'documentAttributeAudio') {
      return attr.duration;
    }
  }
  return undefined;
}

function dimensions(docOrMedia) {
  const doc = docOrMedia?._ === 'messageMediaDocument' ? docOrMedia.document : docOrMedia;
  if(!doc) return undefined;
  if(doc.w !== undefined && doc.h !== undefined) return {w: doc.w, h: doc.h};
  const attrs = doc.attributes;
  if(!attrs) return undefined;
  for(let i = 0; i < attrs.length; ++i) {
    const attr = attrs[i];
    if(attr && attr.w !== undefined && attr.h !== undefined) {
      return {w: attr.w, h: attr.h};
    }
  }
  return undefined;
}

function previewLabel(media, {
  emptyLabel = '',
  fallbackLabel = 'Media',
  maxLen = 60,
  documentFallbackLabel = 'File',
  includeFileName = true,
  includePollQuestion = true,
  webPageLabel = ''
} = {}) {
  if(!media || typeof media !== 'object') return emptyLabel;
  switch(media._) {
    case 'messageMediaPhoto':
      return 'Photo';
    case 'messageMediaDocument': {
      const attrs = media.document?.attributes || [];
      let name = '';
      for(let i = 0; i < attrs.length; ++i) {
        const attr = attrs[i];
        if(attr?._ === 'documentAttributeSticker') return 'Sticker';
        if(attr?._ === 'documentAttributeAnimated') return 'GIF';
        if(attr?._ === 'documentAttributeVideo') {
          return attr.pFlags?.round_message ? 'Video message' : 'Video';
        }
        if(attr?._ === 'documentAttributeAudio') {
          return attr.pFlags?.voice ? 'Voice message' : 'Audio';
        }
        if(includeFileName && attr?._ === 'documentAttributeFilename' && attr.file_name) {
          name = attr.file_name;
        }
      }
      return (includeFileName && truncateText(name, maxLen)) || documentFallbackLabel;
    }
    case 'messageMediaPoll': {
      if(includePollQuestion) {
        const question = media.poll?.question;
        const questionText = typeof question === 'string' ? question : question?.text;
        return truncateText(questionText, maxLen) || 'Poll';
      }
      return 'Poll';
    }
    case 'messageMediaContact':
      return 'Contact';
    case 'messageMediaGeo':
    case 'messageMediaGeoLive':
    case 'messageMediaVenue':
      return 'Location';
    case 'messageMediaDice':
      return truncateText(media.emoticon, maxLen) || 'Dice';
    case 'messageMediaStory':
      return 'Story';
    case 'messageMediaGiveaway':
    case 'messageMediaGiveawayResults':
      return 'Giveaway';
    case 'messageMediaWebPage':
      return webPageLabel;
    case 'messageMediaEmpty':
      return emptyLabel;
    default:
      return fallbackLabel;
  }
}

export default Object.freeze({
  kind,
  isEmpty: (media) => !media || media._ === 'messageMediaEmpty',
  isUnsupported: (media) => media?._ === 'messageMediaUnsupported',
  documentKind,
  webPageKind: (webPage) => (webPage && WEBPAGE_KIND_MAP[webPage._]) || WebPageKind.EMPTY,
  webPageAttributeKind: (attr) => (attr && WEBPAGE_ATTR_KIND_MAP[attr._]) || WebPageAttributeKind.UNKNOWN,
  photoSizeKind: (size) => (size && PHOTO_SIZE_KIND_MAP[size._]) || PhotoSizeKind.EMPTY,
  fileLocationKind: (loc) => (loc && FILE_LOCATION_KIND_MAP[loc._]) || FileLocationKind.UNKNOWN,
  extendedMediaKind: (ext) => (ext && EXTENDED_MEDIA_KIND_MAP[ext._]) || ExtendedMediaKind.NONE,
  isSpoiler: (media) => !!media?.pFlags?.spoiler,
  isSafe: (media) => !!media?.pFlags?.safe,
  isVoice: (entity) => !!(entity?.pFlags?.voice || documentKind(entity) === DocumentKind.VOICE),
  isRound: (entity) => !!(entity?.pFlags?.round || entity?.pFlags?.round_message || documentKind(entity) === DocumentKind.ROUND_VIDEO),
  isAnimated: (entity) => documentKind(entity) === DocumentKind.ANIMATED,
  isSticker: (entity) => documentKind(entity) === DocumentKind.STICKER,
  isVideo: (entity) => {
    const dk = documentKind(entity);
    return dk === DocumentKind.VIDEO || dk === DocumentKind.ROUND_VIDEO;
  },
  isAudio: (entity) => {
    const dk = documentKind(entity);
    return dk === DocumentKind.AUDIO || dk === DocumentKind.VOICE;
  },
  isCustomEmoji: (entity) => documentKind(entity) === DocumentKind.CUSTOM_EMOJI,
  isViaMention: (media) => !!media?.pFlags?.via_mention,
  isForceLargeMedia: (media) => !!media?.pFlags?.force_large_media,
  isForceSmallMedia: (media) => !!media?.pFlags?.force_small_media,
  hasLargeMedia: (webPageOrMedia) => !!(webPageOrMedia?.webpage?.pFlags?.has_large_media || webPageOrMedia?.pFlags?.has_large_media),
  hasVideo: (media) => !!media?.pFlags?.video || !!media?.pFlags?.has_video,
  isGeoEmpty: (geo) => !geo || geo._ === 'geoPointEmpty',
  isStickerSetEmojis: (setOrAttr) => !!setOrAttr?.pFlags?.emojis,
  isStickerTextColor: (attr) => !!attr?.pFlags?.text_color,
  isStickerThumbConverted: (doc) => !!doc?.pFlags?.stickerThumbConverted,
  isTodoOthersCanAppend: (todo) => !!todo?.pFlags?.others_can_append,
  isTodoOthersCanComplete: (todo) => !!todo?.pFlags?.others_can_complete,
  isGiveawayOnlyNewSubscribers: (giveaway) => !!giveaway?.pFlags?.only_new_subscribers,
  isGiveawayParticipating: (info) => !!info?.pFlags?.participating,
  isGiveawayRefunded: (info) => !!info?.pFlags?.refunded,
  isGiveawayWinner: (info) => !!info?.pFlags?.winner,
  isLocationBig: (location) => !!location?.pFlags?.big,
  isPhoto: (entity) => entity?._ === 'photo',
  isDocument: (entity) => entity?._ === 'document',
  isGame: (entity) => entity?._ === 'game',
  isWebPage: (entity) => entity?._ === 'webPage',
  previewLabel,
  fileName,
  duration,
  dimensions,
  isStickerSetIdRef: (ref) => ref?._ === 'inputStickerSetID',
  choosePhotoSize: (photo, boxWidth, boxHeight, useBytes, pushDocumentSize) =>
    choosePhotoSize(photo, boxWidth, boxHeight, useBytes, pushDocumentSize),
  chooseProfileVideoSize: (photo, want) => (photo ? chooseProfileVideoSize(photo, want) : undefined),
  stickerEffectThumb: (doc) => (doc ? getStickerEffectThumb(doc) : undefined),
  documentUrl: (doc, options) => getDocumentURL(doc, options),
  downloadDetails: (options) => getDownloadMediaDetails(options),
  isWebDocument: (entity) => isWebDocument(entity),
  isWebFileLocation: (entity) => !!isWebFileLocation(entity),
  customEmojiStickerSet: (doc) => findDocumentAttribute(doc, 'documentAttributeCustomEmoji')?.stickerset,
  isCustomEmojiTextColor: (doc) => !!findDocumentAttribute(doc, 'documentAttributeCustomEmoji')?.pFlags?.text_color,
  musicAttribute: (docOrMedia) => {
    const doc = docOrMedia?._ === 'messageMediaDocument' ? docOrMedia.document : docOrMedia;
    const attrs = doc?.attributes;
    if(!attrs) return undefined;
    for(let i = 0; i < attrs.length; ++i) {
      const attr = attrs[i];
      if(attr?._ === 'documentAttributeAudio' && !attr.pFlags?.voice && !attr.voice) {
        return attr;
      }
    }
    return undefined;
  },
  createPhotoSize: ({w, h, size, type}) => ({_: 'photoSize', w, h, size, type}),
  createPlaceholderDocument: (id) => ({_: 'document', id, attributes: []}),
  canVideoBeAnimated,
  createStrippedPhoto: (bytes) => ({
    _: 'photo',
    sizes: [{_: 'photoStrippedSize', bytes, type: 'i'}],
    id: 0,
    access_hash: 0,
    date: 0,
    dc_id: 0,
    file_reference: [],
    pFlags: {}
  }),
  createPreviewDocumentMessage: ({file, isAudio, isPhoto, duration, title, performer}) => {
    const attributes = [];
    if(isAudio && (duration !== undefined || title || performer)) {
      attributes.push({
        _: 'documentAttributeAudio',
        duration: duration ?? 0,
        title,
        performer,
        pFlags: {}
      });
    }
    return {
      _: 'message',
      pFlags: {is_outgoing: true},
      mid: 0,
      peerId: 0,
      media: {
        _: 'messageMediaDocument',
        document: {
          _: 'document',
          file,
          file_name: file.name || '',
          size: file.size,
          type: isAudio ? 'audio' : (isPhoto ? 'photo' : undefined),
          access_hash: 0,
          attributes,
          date: 0,
          dc_id: 0,
          file_reference: [],
          id: 0,
          pFlags: {},
          duration
        }
      }
    };
  },
  isInputWebPage: (media) => media?._ === 'inputMediaWebPage',
  attachMenuBotIcon: (attachMenuBot) => (attachMenuBot ? getAttachMenuBotIcon(attachMenuBot) : undefined),
  makeMessageMediaInputForSuggestedPost: (media) => (media ? makeMessageMediaInputForSuggestedPost(media) : undefined),
  isNoPremium: (media) => !!media?.pFlags?.nopremium,
  stickerSetRefKey: (ref) => ref?.id || ref?.short_name || ref?.emoticon || ref?._,
  extendedPreviewPhoto: (extendedMedia) => (extendedMedia ? generatePhotoForExtendedMediaPreview(extendedMedia) : undefined),
  createPlaceholderPhoto: (w, h) => ({
    _: 'photo',
    id: 0,
    sizes: [{
      _: 'photoSize',
      w,
      h,
      type: 'q',
      size: 0
    }],
    pFlags: {},
    access_hash: 0,
    file_reference: [],
    date: 0,
    dc_id: 0
  }),
  audioAttribute: (docOrMedia) => {
    const doc = docOrMedia?._ === 'messageMediaDocument' ? docOrMedia.document : docOrMedia;
    return findDocumentAttribute(doc, 'documentAttributeAudio');
  },
  photoDownloadOptions: (photo, size, queueId, onlyCache) => getPhotoDownloadOptions(photo, size, queueId, onlyCache),
  documentDownloadOptions: (doc, thumb, queueId, onlyCache) => getDocumentDownloadOptions(doc, thumb, queueId, onlyCache),
  hasFileReference: (loc) => !!loc?.file_reference,
  isAllStickersResult: (result) => result?._ === 'messages.allStickers'
});
