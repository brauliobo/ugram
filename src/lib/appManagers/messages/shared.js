import getPhotoInput from '@appManagers/utils/photos/getPhotoInput';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
import deferredPromise from '@helpers/cancellablePromise';
import assumeType from '@helpers/assumeType';
import ctx from '@environment/ctx';
import {NULL_PEER_ID} from '@appManagers/constants';

export const __rest = function(s, e) {
  const t = {};
  for(const p in s) {
    if(Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0) {
      t[p] = s[p];
    }
  }
  if(s != null && typeof Object.getOwnPropertySymbols === 'function') {
    for(let i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
      if(e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i])) {
        t[p[i]] = s[p[i]];
      }
    }
  }
  return t;
};

export const DO_NOT_READ_HISTORY = false;
export const DO_NOT_SEND_MESSAGES = false;
export const SEND_MESSAGES_TO_PAID_QUEUE = false;
export const DO_NOT_DELETE_MESSAGES = false;
export const FETCH_TARGETED_MESSAGE = false;
export const GLOBAL_HISTORY_PEER_ID = NULL_PEER_ID;
export const TOPIC_TITLE_MAX_LENGTH = 16;
export const TOPIC_TITLE_DEFAULT = 'New Chat';
export const EPHEMERAL_MESSAGE_KEEP_DURATION = 2 * 86400;
export const EPHEMERAL_MESSAGE_PRUNE_INTERVAL = 3600e3;
export const EPHEMERAL_REPLY_RESOLVE_DELAY = 2e3;
export const EPHEMERAL_RETRY_KEEP_DURATION = 15 * 60e3;
export const EPHEMERAL_RETRY_MAX_COUNT = 20;

const makeGeoPoint = (_, {latitude, longitude, accuracyRadius}) => {
  const geoPoint = {
    _,
    lat: latitude,
    long: longitude
  };
  if(accuracyRadius !== undefined) {
    geoPoint.accuracy_radius = accuracyRadius;
  }
  return geoPoint;
};

export const getInputGeoPoint = (coords) => makeGeoPoint('inputGeoPoint', coords);

export const getGeoPoint = (coords) => makeGeoPoint('geoPoint', coords);

export const getInputRichMessage = (richMessage) => {
  if(richMessage === undefined || richMessage === null) {
    return;
  }
  if(typeof richMessage === 'string') {
    return {
      _: 'inputRichMessageMarkdown',
      markdown: richMessage
    };
  }
  return {
    _: 'inputRichMessage',
    rtl: richMessage.pFlags.rtl,
    blocks: richMessage.blocks,
    photos: richMessage.photos.length ? richMessage.photos.map(getPhotoInput) : undefined,
    documents: richMessage.documents.length ? richMessage.documents.map(getDocumentInput) : undefined
  };
};

export const getInputAiComposeTone = (tone) => {
  if(typeof tone !== 'string') {
    return tone;
  }
  return {
    _: 'inputAiComposeToneDefault',
    tone
  };
};

export const SUGGESTED_POST_MIN_THRESHOLD_SECONDS = 60; // avoid last minute suggests, or if the user was thinking a lot before clicking send

export const HistoryType = {
  0: 'Chat',
  1: 'Thread',
  2: 'Topic',
  3: 'Saved',
  4: 'Monoforum',
  Chat: 0,
  Thread: 1,
  Topic: 2,
  Saved: 3,
  Monoforum: 4
};

export const processAfter = (cb) => {
  cb();
};

export const passHistoryStorageProperties = new Set([
  '_maxId',
  'count',
  'readMaxId',
  'readOutboxMaxId',
  'maxOutId',
  'replyMarkup',
  'key',
  'wasFetched'
]);

/**
 * What a send resolves with when the server refuses it. The message shows the failure, so the
 * send itself does not reject: most callers have nothing to add.
 */
export const sendRefusal = ({type, code, message}) => ({type, code, message});

export const createPendingAfterRequestOptions = (pendingAfterMsgs, peerId) => {
  const sentRequestOptions = {};
  if(pendingAfterMsgs[peerId]) {
    sentRequestOptions.afterMessageId = pendingAfterMsgs[peerId].messageId;
  }
  return sentRequestOptions;
};

export const trackPendingAfterMessage = (pendingAfterMsgs, peerId, sentRequestOptions, apiPromise) => {
  pendingAfterMsgs[peerId] = sentRequestOptions;
  return apiPromise.finally(() => {
    if(pendingAfterMsgs[peerId] === sentRequestOptions) {
      delete pendingAfterMsgs[peerId];
    }
  });
};

export const buildUploadedInputMedia = ({
  attachType,
  inputFile,
  fileType,
  actionName,
  attributes,
  spoiler,
  stars,
  isGroupedItem
}) => {
  let inputMedia;
  switch(attachType) {
    case 'photo':
      inputMedia = {
        _: 'inputMediaUploadedPhoto',
        file: inputFile,
        pFlags: {
          spoiler: spoiler || undefined
        }
      };
      break;
    default: {
      const pFlags = {
        force_file: actionName === 'sendMessageUploadDocumentAction' || undefined,
        spoiler: spoiler || undefined
      };
      if(stars !== undefined) {
        // * the server rejects a silent paid video without this flag
        // * (it classifies it as a GIF): EXTENDED_MEDIA_TYPE_INVALID
        pFlags.nosound_video = (stars && attachType === 'video') || undefined;
      }
      inputMedia = {
        _: 'inputMediaUploadedDocument',
        file: inputFile,
        mime_type: fileType,
        pFlags,
        attributes
      };
    }
  }
  if(stars && !isGroupedItem) {
    inputMedia = {
      _: 'inputMediaPaidMedia',
      extended_media: [inputMedia],
      stars_amount: '' + stars
    };
  }
  return inputMedia;
};

export const attachUploadedMediaThumb = async(inputMedia, thumbUploadPromise, log) => {
  if(!thumbUploadPromise) {
    return;
  }
  try {
    const thumbUploadResult = await thumbUploadPromise;
    assumeType(inputMedia);
    inputMedia.thumb = thumbUploadResult.file;
    inputMedia.video_cover = thumbUploadResult.coverPhoto;
  } catch(err) {
    log.error('sendFile thumb upload error:', err);
  }
};

export const processLocalPtsUpdate = (apiUpdatesManager, affected) => {
  apiUpdatesManager.processLocalUpdate({
    _: 'updatePts',
    pts: affected.pts,
    pts_count: affected.pts_count
  });
};

export const resolveSendEphemeralContext = (manager, peerId, options, text = '') => {
  if(options.forceOrdinary) {
    return options.ephemeral ? {drop: true} : undefined;
  }
  return manager.getEphemeralSendContext(
    peerId,
    text,
    options.replyToMsgId,
    options.replyTo,
    options.ephemeral,
    options.ephemeralReceiverId
  );
};

export class Batcher {
  constructor(options) {
    this.batchMap = new Map();
    this.delay = options.delay ?? 0;
    this.debounce = options.debounce ?? false;
    this._processBatch = options.processBatch;
  }

  async processBatch() {
    await this._processBatch(this.batchMap);
    this.timeoutId = undefined;
    if(this.batchMap.size) {
      this.scheduleBatch();
    }
  }

  scheduleBatch() {
    if(this.debounce && this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = undefined;
    }
    if(!this.timeoutId) {
      this.timeoutId = ctx.setTimeout(() => {
        this.processBatch();
      }, this.delay);
    }
  }

  addToBatch(key, id) {
    if(!this.batchMap.has(key)) {
      this.batchMap.set(key, new Map());
    }
    const idMap = this.batchMap.get(key);
    const existingPromise = idMap.get(id);
    if(existingPromise) {
      return existingPromise;
    }
    const promise = deferredPromise();
    idMap.set(id, promise);
    this.scheduleBatch();
    return promise;
  }
}
