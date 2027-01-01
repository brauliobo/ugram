import backend from '@backend';
import {PhotoSizeKind} from '@backend/model';
import host from '@/host';
import Icon from '@components/icon';
import wrapMediaSpoiler from '@components/wrappers/mediaSpoiler';
import wrapPhoto from '@components/wrappers/photo';

const VIDEO_TYPES = new Set(['video', 'gif', 'round']);
const VIDEO_FRAME_THUMB_SIZE = 40;
const VIDEO_FRAME_TIMEOUT_MS = 5000;
const MAX_VIDEO_FRAME_CACHE = 200;
const MAX_CONCURRENT_EXTRACTIONS = 2;

const videoFrameThumbCache = new Map();
const videoFrameInFlight = new Map();
const extractionQueue = [];
let activeExtractions = 0;

const FALLBACK_ICON_BY_KIND = {
  photo: 'image',
  video: 'play',
  gif: 'play',
  round: 'play',
  audio: 'music',
  voice: 'microphone',
  sticker: 'smile',
  document: 'document'
};

function cacheVideoFrameThumb(docId, dataUrl) {
  if(!docId || !dataUrl) {
    return;
  }
  if(videoFrameThumbCache.size >= MAX_VIDEO_FRAME_CACHE) {
    const oldestKey = videoFrameThumbCache.keys().next().value;
    if(oldestKey !== undefined) {
      videoFrameThumbCache.delete(oldestKey);
    }
  }
  videoFrameThumbCache.set(docId, dataUrl);
}

function captureVideoFrameDataUrl(videoEl) {
  if(!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = VIDEO_FRAME_THUMB_SIZE;
    canvas.height = VIDEO_FRAME_THUMB_SIZE;
    const ctx = canvas.getContext('2d');
    if(!ctx) {
      return null;
    }
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    const side = Math.min(vw, vh);
    const sx = (vw - side) / 2;
    const sy = (vh - side) / 2;
    ctx.drawImage(videoEl, sx, sy, side, side, 0, 0, VIDEO_FRAME_THUMB_SIZE, VIDEO_FRAME_THUMB_SIZE);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch(_err) {
    return null;
  }
}

function runNextExtraction() {
  while(activeExtractions < MAX_CONCURRENT_EXTRACTIONS && extractionQueue.length) {
    const job = extractionQueue.shift();
    if(!job) {
      continue;
    }
    activeExtractions++;
    job().finally(() => {
      activeExtractions = Math.max(0, activeExtractions - 1);
      runNextExtraction();
    });
  }
}

export function extractVideoFirstFrameThumbnail(doc, {getCacheContextImpl} = {}) {
  const docId = doc?.id ? String(doc.id) : '';
  if(!docId || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if(videoFrameThumbCache.has(docId)) {
    return Promise.resolve(videoFrameThumbCache.get(docId));
  }
  if(videoFrameInFlight.has(docId)) {
    return videoFrameInFlight.get(docId);
  }

  const cacheContext = typeof getCacheContextImpl === 'function'
    ? getCacheContextImpl(doc)
    : host.caches.peekThumbContext(doc);
  const url = cacheContext?.url;
  if(!url) {
    return Promise.resolve(null);
  }

  const promise = new Promise((resolve) => {
    extractionQueue.push(() => new Promise((done) => {
      let settled = false;
      let video;
      let timer;

      const finish = (dataUrl) => {
        if(settled) {
          return;
        }
        settled = true;
        if(timer) {
          clearTimeout(timer);
        }
        if(video) {
          video.onloadeddata = null;
          video.onseeked = null;
          video.onerror = null;
          try {
            video.pause();
            video.removeAttribute('src');
            video.load();
          } catch(_err) {}
        }
        if(dataUrl) {
          cacheVideoFrameThumb(docId, dataUrl);
        }
        videoFrameInFlight.delete(docId);
        resolve(dataUrl || null);
        done();
      };

      try {
        video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.crossOrigin = 'anonymous';
        timer = setTimeout(() => finish(null), VIDEO_FRAME_TIMEOUT_MS);
        video.onerror = () => finish(null);
        video.onloadeddata = () => {
          const immediate = captureVideoFrameDataUrl(video);
          if(immediate) {
            finish(immediate);
            return;
          }
          finish(null);
        };
        video.src = url;
      } catch(_err) {
        finish(null);
      }
    }));
    runNextExtraction();
  });

  videoFrameInFlight.set(docId, promise);
  return promise;
}

export function clearVideoFrameThumbCache() {
  videoFrameThumbCache.clear();
  videoFrameInFlight.clear();
  extractionQueue.length = 0;
  activeExtractions = 0;
}

function applyExtractedVideoThumb(mediaContainer, dataUrl, iconImpl) {
  if(!mediaContainer || !dataUrl) {
    return;
  }
  const img = document.createElement('img');
  img.className = 'media-photo';
  img.src = dataUrl;
  img.decoding = 'async';
  mediaContainer.classList.remove('is-fallback');
  mediaContainer.replaceChildren(img, iconImpl('play', 'dialog-subtitle-media-play'));
}

export function classifyDialogSubtitleMediaKind(message, media) {
  if(!media || typeof media !== 'object') {
    return null;
  }
  if(backend.model.media.isPhoto(media)) {
    return 'photo';
  }
  if(!backend.model.media.isDocument(media)) {
    return null;
  }
  const type = media.type;
  const mimeType = backend.model.media.mimeType(media);
  if(type === 'round' || backend.model.media.isRound(message?.media)) {
    return 'round';
  }
  if(type === 'gif') {
    return 'gif';
  }
  if(type === 'video' || backend.model.media.hasVideo(message?.media) || mimeType?.startsWith('video/')) {
    return 'video';
  }
  if(type === 'voice' || backend.model.media.isVoice(message?.media)) {
    return 'voice';
  }
  if(type === 'audio' || mimeType?.startsWith('audio/')) {
    return 'audio';
  }
  if(type === 'sticker') {
    return 'sticker';
  }
  return 'document';
}

export function buildDialogSubtitleMedia({
  lastMessage,
  isSensitive = false,
  middleware,
  wrapPhotoImpl = wrapPhoto,
  wrapMediaSpoilerImpl = wrapMediaSpoiler,
  iconImpl = Icon,
  extractVideoFrameImpl = extractVideoFirstFrameThumbnail
}) {
  if(!lastMessage || backend.model.media.selfDestructSeconds(lastMessage.media)) {
    return {mediaContainer: null, mediaParts: [], withoutMediaType: false};
  }

  const media = backend.model.message.media(lastMessage, true);
  const kind = classifyDialogSubtitleMediaKind(lastMessage, media);
  if(!kind) {
    return {mediaContainer: null, mediaParts: [], withoutMediaType: false};
  }

  const videoCover = backend.model.media.videoCover(lastMessage.media);
  const thumbSource = backend.model.media.isPhoto(videoCover) ? videoCover : media;
  const size = thumbSource ? backend.model.media.choosePhotoSize(thumbSource, 20, 20, true) : undefined;
  const mediaContainer = document.createElement('div');
  mediaContainer.classList.add('dialog-subtitle-media');
  if(kind === 'round') {
    mediaContainer.classList.add('is-round');
  }

  const mediaParts = [];
  if(size && backend.model.media.photoSizeKind(size) !== PhotoSizeKind.EMPTY) {
    const spoiler = backend.model.media.isSpoiler(lastMessage.media);
    mediaParts.push(wrapPhotoImpl({
      photo: thumbSource,
      message: lastMessage,
      container: mediaContainer,
      withoutPreloader: true,
      size
    }).then(() => {
      if(spoiler || isSensitive) {
        return wrapMediaSpoilerImpl({
          media: thumbSource,
          width: 20,
          height: 20,
          multiply: 0.1,
          middleware,
          animationGroup: 'none'
        }).then((el) => {
          mediaContainer.append(el);
          return mediaContainer;
        });
      }
      return mediaContainer;
    }));
    if(VIDEO_TYPES.has(kind)) {
      mediaContainer.append(iconImpl('play', 'dialog-subtitle-media-play'));
    }
  } else {
    const docId = media?.id ? String(media.id) : '';
    const cachedFrame = VIDEO_TYPES.has(kind) && docId ? videoFrameThumbCache.get(docId) : null;
    if(cachedFrame) {
      applyExtractedVideoThumb(mediaContainer, cachedFrame, iconImpl);
    } else {
      mediaContainer.classList.add('is-fallback', `is-${kind}`);
      const fallbackIcon = FALLBACK_ICON_BY_KIND[kind] || 'document';
      mediaContainer.append(iconImpl(fallbackIcon, 'dialog-subtitle-media-icon'));
      if(VIDEO_TYPES.has(kind) && backend.model.media.isDocument(media) && !backend.model.media.isSpoiler(lastMessage.media) && !isSensitive) {
        void Promise.resolve(extractVideoFrameImpl(media)).then((dataUrl) => {
          if(!dataUrl || (typeof middleware === 'function' && !middleware())) {
            return;
          }
          applyExtractedVideoThumb(mediaContainer, dataUrl, iconImpl);
        }).catch(() => {});
      }
    }
    mediaParts.push(mediaContainer);
  }

  return {
    mediaContainer,
    mediaParts,
    withoutMediaType: true
  };
}
