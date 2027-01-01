import {MIME_TYPE_EXTENSION_MAP} from '@environment/mimeTypeMap';
import {toastNew} from '@components/toast';
import {getPlatformDownloads, getPlatformHost, getPlatformShell, PLATFORM_IDS} from '@/ugram/platform';
import backend from '@backend';

export function isAndroidNativeHost() {
  return getPlatformHost().id === PLATFORM_IDS.ANDROID;
}

export function isAndroidNativeFilesSupported() {
  if(!isAndroidNativeHost()) {
    return false;
  }
  const downloads = getPlatformDownloads();
  return Boolean(downloads && typeof downloads.openFile === 'function' && typeof downloads.saveToDownloads === 'function');
}

export function canAndroidSystemShare() {
  if(!isAndroidNativeHost()) {
    return false;
  }
  const shell = getPlatformShell();
  const downloads = getPlatformDownloads();
  return Boolean(typeof shell?.share === 'function' || typeof downloads?.shareFile === 'function');
}

export function getAndroidMediaFileKey(media) {
  if(!media) {
    return '';
  }
  const prefix = backend.model.media.isDocument(media) ? 'doc' : 'media';
  return media.id ? `${prefix}_${media.id}` : '';
}

export function resolveAndroidMediaFileName(media) {
  if(!media) {
    return 'file';
  }
  const fileName = backend.model.media.documentName(media);
  if(fileName) {
    return fileName;
  }
  const isPhoto = backend.model.media.isPhoto(media);
  const mime = backend.model.media.mimeType(media) || (isPhoto ? 'image/jpeg' : '');
  const ext = MIME_TYPE_EXTENSION_MAP[mime] || (isPhoto ? 'jpg' : 'bin');
  const kindPrefix = isPhoto ? 'photo' : (backend.model.media.isDocument(media) ? 'document' : 'media');
  return `${kindPrefix}_${media.id || Date.now()}.${ext}`;
}

export function resolveAndroidMediaMimeType(media, blob) {
  return blob?.type || backend.model.media.mimeType(media) || (backend.model.media.isPhoto(media) ? 'image/jpeg' : 'application/octet-stream');
}

export async function ensureMediaSavedOnAndroid(media, {queueId, exportPublic = false} = {}) {
  const downloads = getPlatformDownloads();
  if(!media || !isAndroidNativeFilesSupported() || !downloads) {
    return null;
  }
  const fileKey = getAndroidMediaFileKey(media);
  const fileName = resolveAndroidMediaFileName(media);
  const mimeType = resolveAndroidMediaMimeType(media);
  if(fileKey && typeof downloads.hasFile === 'function' && downloads.hasFile(fileKey)) {
    const filePath = downloads.getFilePath?.(fileKey) || fileKey;
    if(exportPublic) {
      await downloads.saveToPublicStorage?.(filePath, mimeType);
    }
    return {ok: true, fileKey, filePath, fileName, mimeType, cached: true};
  }

  const downloadOptions = {media};
  if(queueId !== undefined) {
    downloadOptions.queueId = queueId;
  }
  if(backend.model.media.isPhoto(media) && Array.isArray(media.sizes) && media.sizes.length) {
    downloadOptions.thumb = media.sizes[media.sizes.length - 1];
  }
  const {default: appDownloadManager} = await import('@lib/appDownloadManager');
  const blob = await appDownloadManager.downloadMedia(downloadOptions, 'disc');
  if(!blob) {
    return null;
  }
  const resolvedMime = resolveAndroidMediaMimeType(media, blob);
  const saved = await downloads.saveToDownloads({
    blob,
    fileName,
    mimeType: resolvedMime,
    fileKey: fileKey || fileName,
    exportPublic
  });
  if(!saved?.ok) {
    return null;
  }
  return {
    ok: true,
    fileKey: saved.fileKey || fileKey || fileName,
    filePath: saved.filePath || saved.fileKey || fileKey,
    fileName: saved.fileName || fileName,
    mimeType: resolvedMime,
    cached: false
  };
}

export async function openMediaWithAndroidSystem(media, {queueId} = {}) {
  if(!isAndroidNativeFilesSupported() || !media) {
    return false;
  }
  try {
    const saved = await ensureMediaSavedOnAndroid(media, {queueId, exportPublic: false});
    if(!saved) {
      return false;
    }
    const res = await getPlatformDownloads().openFile(saved.filePath || saved.fileKey, saved.mimeType);
    return Boolean(res?.ok);
  } catch(_err) {
    toastNew({langPackKey: 'Error.AnError'});
    return false;
  }
}

export async function shareMediaWithAndroidSystem({media, text = '', title = '', queueId} = {}) {
  if(!canAndroidSystemShare() || !media) {
    return false;
  }
  try {
    const saved = await ensureMediaSavedOnAndroid(media, {queueId, exportPublic: false});
    if(!saved) {
      return false;
    }
    const res = await getPlatformDownloads().shareFile({
      fileKeyOrPath: saved.filePath || saved.fileKey,
      mimeType: saved.mimeType,
      text: text || '',
      title: title || saved.fileName
    });
    return Boolean(res?.ok);
  } catch(_err) {
    toastNew({langPackKey: 'Error.AnError'});
    return false;
  }
}

export async function shareMessageWithAndroidSystem({message, selectedText = '', linkUrl = '', queueId} = {}) {
  if(!canAndroidSystemShare()) {
    return false;
  }
  const media = message ? backend.model.message.media(message, true) : null;
  if(media && !selectedText && isAndroidNativeFilesSupported()) {
    return shareMediaWithAndroidSystem({
      media,
      text: message?.message || linkUrl || '',
      queueId
    });
  }
  const text = (selectedText || message?.message || linkUrl || '').trim();
  if(!text && !linkUrl) {
    return false;
  }
  getPlatformShell().share?.({
    title: '',
    text,
    url: linkUrl || ''
  });
  return true;
}

export async function shareMessagesWithAndroidSystem(messages, {queueId} = {}) {
  if(!canAndroidSystemShare() || !Array.isArray(messages) || !messages.length) {
    return false;
  }
  const downloads = getPlatformDownloads();
  const textParts = [];
  const mediaItems = [];
  for(const msg of messages) {
    if(!msg) {
      continue;
    }
    if(msg.message) {
      textParts.push(msg.message);
    }
    const media = backend.model.message.media(msg, true);
    if(media) {
      mediaItems.push(media);
    }
  }
  const combinedText = textParts.join('\n\n').trim();
  if(mediaItems.length && isAndroidNativeFilesSupported() && typeof downloads?.shareFiles === 'function') {
    const savedKeys = [];
    let commonMime = '';
    for(const media of mediaItems) {
      const saved = await ensureMediaSavedOnAndroid(media, {queueId, exportPublic: false});
      if(saved) {
        savedKeys.push(saved.filePath || saved.fileKey);
        if(!commonMime) {
          commonMime = saved.mimeType;
        } else if(commonMime !== saved.mimeType) {
          commonMime = '*/*';
        }
      }
    }
    if(savedKeys.length) {
      const res = await downloads.shareFiles({
        fileKeys: savedKeys,
        mimeType: commonMime || '*/*',
        text: combinedText
      });
      return Boolean(res?.ok);
    }
  }
  if(combinedText) {
    getPlatformShell().share?.({title: '', text: combinedText, url: ''});
    return true;
  }
  return false;
}
