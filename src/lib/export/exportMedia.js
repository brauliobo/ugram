import {MIME_TYPE_EXTENSION_MAP} from '@environment/mimeTypeMap';

export const MB = 1024 * 1024;
export const DEFAULT_MEDIA_MAX_SIZE_MB = 8;
export const MIN_MEDIA_MAX_SIZE_MB = 1;
export const MAX_MEDIA_MAX_SIZE_MB = 64;
export const MEDIA_MAX_SIZE_PRESETS_MB = [8, 16, 32, 64];

export const MEDIA_FOLDER_BY_TYPE = {
  photo: 'photos',
  videos: 'video_files',
  videoMessages: 'video_files',
  gifs: 'video_files',
  voiceMessages: 'voice_messages',
  stickers: 'files',
  files: 'files'
};

export const TDESKTOP_MEDIA_TYPE_MAP = {
  videos: 'video_file',
  videoMessages: 'video_message',
  voiceMessages: 'voice_message',
  stickers: 'sticker',
  gifs: 'animation'
};

const DEFAULT_EXT_BY_TYPE = {
  photo: 'jpg',
  videos: 'mp4',
  videoMessages: 'mp4',
  gifs: 'mp4',
  voiceMessages: 'ogg',
  stickers: 'webp',
  files: 'bin'
};

const DEFAULT_PREFIX_BY_TYPE = {
  photo: 'photo',
  videos: 'video',
  videoMessages: 'round_video',
  gifs: 'animation',
  voiceMessages: 'voice',
  stickers: 'sticker',
  files: 'file'
};

export function clampMediaMaxSizeMb(value) {
  const numeric = Number(value);
  if(!Number.isFinite(numeric) || numeric <= 0) return DEFAULT_MEDIA_MAX_SIZE_MB;
  return Math.min(MAX_MEDIA_MAX_SIZE_MB, Math.max(MIN_MEDIA_MAX_SIZE_MB, Math.round(numeric)));
}

export function classifyDocumentMediaType(document) {
  const attributes = Array.isArray(document?.attributes) ? document.attributes : [];
  const mimeType = String(document?.mime_type || '');
  for(const attr of attributes) {
    if(attr?._ === 'documentAttributeSticker') return 'stickers';
    if(attr?._ === 'documentAttributeAnimated') return 'gifs';
    if(attr?._ === 'documentAttributeAudio' && attr.pFlags?.voice) return 'voiceMessages';
    if(attr?._ === 'documentAttributeVideo' && attr.pFlags?.round_message) return 'videoMessages';
    if(attr?._ === 'documentAttributeVideo') return 'videos';
  }
  if(mimeType.startsWith('video/')) return 'videos';
  if(mimeType === 'image/gif') return 'gifs';
  return 'files';
}

function getPhotoSizeBytes(sizeObj) {
  if(!sizeObj || typeof sizeObj !== 'object') return 0;
  if(typeof sizeObj.size === 'number' && Number.isFinite(sizeObj.size)) return sizeObj.size;
  if(Array.isArray(sizeObj.sizes) && sizeObj.sizes.length) {
    const last = Number(sizeObj.sizes[sizeObj.sizes.length - 1]);
    if(Number.isFinite(last)) return last;
  }
  if(sizeObj.bytes?.length) return sizeObj.bytes.length;
  return 0;
}

export function selectPhotoDownloadThumb(photo) {
  const sizes = Array.isArray(photo?.sizes) ? photo.sizes : [];
  if(!sizes.length) return undefined;

  const downloadable = sizes.filter((s) => s && (s._ === 'photoSize' || s._ === 'photoSizeProgressive'));
  const candidates = downloadable.length ?
    downloadable :
    sizes.filter((s) => s && s._ !== 'photoSizeEmpty' && s._ !== 'photoStrippedSize');
  const pool = candidates.length ? candidates : sizes;

  let best = pool[0];
  let bestScore = getPhotoSizeBytes(best) || ((best?.w || 0) * (best?.h || 0));
  for(let i = 1; i < pool.length; ++i) {
    const current = pool[i];
    const score = getPhotoSizeBytes(current) || ((current?.w || 0) * (current?.h || 0));
    if(score >= bestScore) {
      best = current;
      bestScore = score;
    }
  }
  return best;
}

export function extractMediaDescriptor(message, mediaOptions) {
  const media = message?.media;
  if(!media || media._ === 'messageMediaEmpty') return undefined;

  if(media._ === 'messageMediaPhoto' && media.photo) {
    if(!mediaOptions?.photos) return undefined;
    const thumb = selectPhotoDownloadThumb(media.photo);
    const size = getPhotoSizeBytes(thumb) || undefined;
    return {
      type: 'photo',
      folder: MEDIA_FOLDER_BY_TYPE.photo,
      id: media.photo.id !== undefined ? String(media.photo.id) : undefined,
      messageId: message?.id,
      media: media.photo,
      thumb,
      mimeType: 'image/jpeg',
      size,
      fileName: undefined,
      duration: undefined
    };
  }

  if(media._ === 'messageMediaDocument' && media.document) {
    const doc = media.document;
    const category = classifyDocumentMediaType(doc);
    if(!mediaOptions?.[category]) return undefined;
    const attributes = Array.isArray(doc.attributes) ? doc.attributes : [];
    const fileNameAttr = attributes.find((attr) => attr?._ === 'documentAttributeFilename');
    const mediaAttr = attributes.find((attr) => attr?._ === 'documentAttributeVideo' || attr?._ === 'documentAttributeAudio');
    const size = doc.size !== undefined ? Number(doc.size) : undefined;
    return {
      type: category,
      folder: MEDIA_FOLDER_BY_TYPE[category] || 'files',
      id: doc.id !== undefined ? String(doc.id) : undefined,
      messageId: message?.id,
      media: doc,
      thumb: undefined,
      fileName: fileNameAttr?.file_name || doc.file_name || undefined,
      mimeType: doc.mime_type || undefined,
      size: Number.isFinite(size) ? size : undefined,
      duration: mediaAttr?.duration !== undefined ? Number(mediaAttr.duration) : undefined
    };
  }

  return undefined;
}

export function sanitizeFileNameSegment(rawName) {
  if(typeof rawName !== 'string') return '';
  const base = rawName.split(/[\\/]/).pop() || '';
  return base
  .replace(/\.\.+/g, '.')
  .replace(/[^\w.\-() ]+/g, '_')
  .trim()
  .replace(/^\.+/, '');
}

function resolveExtension(descriptor, sanitizedName) {
  if(sanitizedName && /\.[A-Za-z0-9]{1,8}$/.test(sanitizedName)) {
    return '';
  }
  const mimeType = String(descriptor?.mimeType || '').split(';')[0].trim().toLowerCase();
  if(mimeType && MIME_TYPE_EXTENSION_MAP[mimeType]) {
    return MIME_TYPE_EXTENSION_MAP[mimeType];
  }
  if(mimeType === 'audio/ogg' || mimeType === 'audio/opus') return 'ogg';
  if(mimeType === 'audio/mp4' || mimeType === 'audio/x-m4a') return 'm4a';
  if(mimeType === 'text/plain') return 'txt';
  return DEFAULT_EXT_BY_TYPE[descriptor?.type] || 'bin';
}

export function buildMediaRelativePath(descriptor, usedPaths = new Set()) {
  const folder = descriptor?.folder || MEDIA_FOLDER_BY_TYPE[descriptor?.type] || 'files';
  const idPart = sanitizeFileNameSegment(String(descriptor?.id ?? descriptor?.messageId ?? 'item')) || 'item';
  const sanitizedFileName = descriptor?.type === 'photo' ? '' : sanitizeFileNameSegment(descriptor?.fileName || '');

  let baseFileName;
  if(sanitizedFileName) {
    const ext = resolveExtension(descriptor, sanitizedFileName);
    baseFileName = ext ? `${sanitizedFileName}.${ext}` : sanitizedFileName;
  } else {
    const prefix = DEFAULT_PREFIX_BY_TYPE[descriptor?.type] || 'file';
    const ext = resolveExtension(descriptor, '');
    baseFileName = `${prefix}_${idPart}.${ext}`;
  }

  let candidate = `${folder}/${baseFileName}`;
  if(!usedPaths.has(candidate)) {
    usedPaths.add(candidate);
    return candidate;
  }

  const dotIdx = baseFileName.lastIndexOf('.');
  const stem = dotIdx > 0 ? baseFileName.slice(0, dotIdx) : baseFileName;
  const extPart = dotIdx > 0 ? baseFileName.slice(dotIdx) : '';
  let suffix = 2;
  while(usedPaths.has(candidate)) {
    candidate = `${folder}/${stem}_${suffix}${extPart}`;
    ++suffix;
  }
  usedPaths.add(candidate);
  return candidate;
}

export async function blobToUint8Array(data) {
  if(!data) return undefined;
  if(data instanceof Uint8Array) return data;
  if(ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if(data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  if(typeof data.arrayBuffer === 'function') {
    return new Uint8Array(await data.arrayBuffer());
  }
  if(typeof data.bytes === 'function') {
    return await data.bytes();
  }
  if(typeof FileReader !== 'undefined' && typeof Blob !== 'undefined' && data instanceof Blob) {
    const buffer = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('Failed to read blob'));
      reader.readAsArrayBuffer(data);
    });
    return new Uint8Array(buffer);
  }
  if(typeof data === 'string') {
    return new TextEncoder().encode(data);
  }
  return undefined;
}

export async function downloadMediaForExport({
  descriptor,
  maxSizeBytes,
  downloadManager,
  isCancelled
}) {
  if(isCancelled?.()) return {status: 'cancelled'};

  if(maxSizeBytes > 0 && descriptor?.size && descriptor.size > maxSizeBytes) {
    return {
      status: 'skipped',
      reason: 'oversized',
      size: descriptor.size
    };
  }

  if(typeof downloadManager?.downloadMedia !== 'function') {
    return {
      status: 'failed',
      reason: 'Download manager is unavailable'
    };
  }

  const baseOptions = {media: descriptor.media};
  if(descriptor.thumb) {
    baseOptions.thumb = descriptor.thumb;
  }

  let rawData;
  let fromCache = false;
  try {
    rawData = await downloadManager.downloadMedia({...baseOptions, onlyCache: true}, 'blob');
    if(rawData) fromCache = true;
  } catch{
    rawData = undefined;
  }

  if(!rawData) {
    if(isCancelled?.()) return {status: 'cancelled'};
    try {
      rawData = await downloadManager.downloadMedia(baseOptions, 'blob');
    } catch(error) {
      return {
        status: 'failed',
        reason: error instanceof Error && error.message ? error.message : String(error || 'Download failed')
      };
    }
  }

  if(isCancelled?.()) return {status: 'cancelled'};

  let bytes;
  try {
    bytes = await blobToUint8Array(rawData);
  } catch(error) {
    return {
      status: 'failed',
      reason: error instanceof Error && error.message ? error.message : String(error || 'Failed to read media')
    };
  }

  if(!bytes || bytes.byteLength === 0) {
    return {
      status: 'failed',
      reason: 'Empty media payload'
    };
  }

  if(maxSizeBytes > 0 && bytes.byteLength > maxSizeBytes) {
    return {
      status: 'skipped',
      reason: 'oversized',
      size: bytes.byteLength
    };
  }

  return {
    status: 'downloaded',
    bytes,
    size: bytes.byteLength,
    fromCache
  };
}
