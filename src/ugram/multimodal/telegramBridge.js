import requireDelivery from '@helpers/requireDelivery';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import {composeShareText, inferShareKind, isValidMode} from '@/ugram/multimodal/constants';
import multimodalController from '@/ugram/multimodal/controller';
import backend from '@backend';
import {EntityKind, MediaKind} from '@backend/model';
export {
  destroyTelegramAutomationRuntime,
  executeTelegramForward,
  executeTelegramSend,
  extractIncomingTelegramMessage,
  initTelegramAutomationRuntime,
  listCachedTelegramPeers,
  setTelegramAutomationServices
} from '@/ugram/multimodal/telegramAutomationRuntime';

const TELEGRAM_BRIDGE_STATE_KEY = Symbol.for('ugram.telegramBridge.state');
const MAX_MEDIA_BYTES = 8 * 1024 * 1024;
const MEDIA_DOWNLOAD_TIMEOUT_MS = 6000;

async function resolveGlobalOrImport(globalKey, loader) {
  if(typeof window !== 'undefined' && window[globalKey]) {
    return window[globalKey];
  }
  const mod = await loader();
  return mod.default;
}

const defaultServices = Object.freeze({
  async getSharingPicker() {
    const mod = await import('@components/popups/pickUser');
    return mod.showSharingPicker2Popup;
  },
  getAppImManager() {
    return resolveGlobalOrImport('appImManager', () => import('@lib/appImManager'));
  },
  async getPopupDeps() {
    const [popupMod, newMediaMod, mimeSupportMod, getFileMimeMod, movMod] = await Promise.all([
      import('@components/popups'),
      import('@components/popups/newMedia'),
      import('@environment/mediaMimeTypesSupport'),
      import('@helpers/files/getFileMimeType'),
      import('@helpers/movToVideo')
    ]);
    return {
      PopupElement: popupMod.default,
      PopupNewMedia: newMediaMod.default,
      MEDIA_MIME_TYPES_SUPPORTED: mimeSupportMod.default,
      getFileMimeType: getFileMimeMod.default,
      isConvertibleMov: movMod.isConvertibleMov
    };
  },
  getAppDownloadManager() {
    return resolveGlobalOrImport('appDownloadManager', () => import('@lib/appDownloadManager'));
  },
  async getChoosePhotoSize() {
    return (photo, boxWidth, boxHeight, useBytes, pushDocumentSize) =>
      backend.model.media.choosePhotoSize(photo, boxWidth, boxHeight, useBytes, pushDocumentSize);
  },
  getRootScope() {
    return resolveGlobalOrImport('rootScope', () => import('@lib/rootScope'));
  }
});

const bridgeState = globalThis[TELEGRAM_BRIDGE_STATE_KEY] || (globalThis[TELEGRAM_BRIDGE_STATE_KEY] = {
  services: defaultServices
});

export function setTelegramBridgeServices(overrides) {
  bridgeState.services = overrides ? Object.freeze({...defaultServices, ...overrides}) : defaultServices;
}

function uint8ArrayToBase64(bytes) {
  if(typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for(let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export async function blobToDataUrl(blob, fallbackMime = 'application/octet-stream') {
  if(!blob) {
    return '';
  }
  const mime = blob.type || fallbackMime;
  if(typeof FileReader === 'function') {
    try {
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(reader.error || new Error('FileReader failed'));
        reader.readAsDataURL(blob);
      });
    } catch(err) {
      // Fall through to arrayBuffer conversion
    }
  }
  if(typeof blob.arrayBuffer === 'function') {
    const buffer = await blob.arrayBuffer();
    const base64 = uint8ArrayToBase64(new Uint8Array(buffer));
    return `data:${mime};base64,${base64}`;
  }
  return '';
}

export function dataUrlToFile(descriptor, index = 0) {
  if(!descriptor) {
    return null;
  }
  if(typeof File === 'function' && descriptor instanceof File) {
    return descriptor;
  }
  const dataUrl = typeof descriptor.dataUrl === 'string' ? descriptor.dataUrl : '';
  if(!dataUrl.startsWith('data:')) {
    return null;
  }
  const commaIdx = dataUrl.indexOf(',');
  if(commaIdx === -1) {
    return null;
  }
  const header = dataUrl.slice(5, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const isBase64 = header.includes(';base64');
  const mimeFromHeader = header.split(';')[0] || '';
  const mime = descriptor.mime || mimeFromHeader || 'application/octet-stream';
  const ext = mime.includes('/') ? mime.split('/')[1].split('+')[0] : 'bin';
  const name = descriptor.name || `shared-file-${index + 1}.${ext}`;

  let bytes;
  if(isBase64) {
    if(typeof atob === 'function') {
      const binary = atob(body);
      bytes = new Uint8Array(binary.length);
      for(let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
    } else if(typeof Buffer !== 'undefined') {
      bytes = new Uint8Array(Buffer.from(body, 'base64'));
    } else {
      return null;
    }
  } else {
    const decoded = decodeURIComponent(body);
    bytes = new TextEncoder().encode(decoded);
  }

  return new File([bytes], name, {type: mime});
}

function extractUrlFromMessage(message, explicitLinkUrl) {
  if(typeof explicitLinkUrl === 'string' && explicitLinkUrl.trim()) {
    return explicitLinkUrl.trim();
  }
  const webpageUrl = message?.media?.webpage?.url;
  if(typeof webpageUrl === 'string' && webpageUrl.trim()) {
    return webpageUrl.trim();
  }
  const entities = Array.isArray(message?.entities) ? message.entities : [];
  const rawText = typeof message?.message === 'string' ? message.message : '';
  for(const entity of entities) {
    if(!entity) continue;
    const entityKind = backend.model.entity.kind(entity);
    if(entityKind === EntityKind.TEXT_URL && typeof entity.url === 'string' && entity.url.trim()) {
      return entity.url.trim();
    }
    if(entityKind === EntityKind.URL && rawText && typeof entity.offset === 'number' && typeof entity.length === 'number') {
      const candidate = rawText.slice(entity.offset, entity.offset + entity.length).trim();
      if(candidate) {
        return /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
      }
    }
  }
  return '';
}

async function resolvePeerLabel(message, peerId) {
  if(typeof message?.post_author === 'string' && message.post_author.trim()) {
    return message.post_author.trim();
  }
  if(!peerId) {
    return '';
  }
  try {
    const rootScope = await bridgeState.services.getRootScope();
    const peer = await backend.peers.getPeer(peerId);
    if(!peer) {
      return '';
    }
    const displayName = getPeerDisplayName(peer, {includeUsername: false});
    if(displayName) {
      return displayName;
    }
    if(typeof peer.username === 'string' && peer.username.trim()) {
      return `@${peer.username.trim()}`;
    }
  } catch(err) {
    // Peer lookup is optional
  }
  return '';
}

async function tryExtractMessageMedia(message) {
  const media = message?.media;
  if(!media) {
    return [];
  }
  let targetMedia = null;
  let thumb = undefined;
  let fallbackName = 'telegram-media';
  let fallbackMime = 'application/octet-stream';

  const mediaKind = backend.model.media.kind(media);
  if(mediaKind === MediaKind.PHOTO && media.photo) {
    targetMedia = media.photo;
    fallbackName = `photo-${media.photo.id || Date.now()}.jpg`;
    fallbackMime = 'image/jpeg';
    try {
      const choosePhotoSize = await bridgeState.services.getChoosePhotoSize();
      thumb = choosePhotoSize(media.photo, 1280, 1280);
    } catch(err) {
      thumb = Array.isArray(media.photo.sizes) ? media.photo.sizes[media.photo.sizes.length - 1] : undefined;
    }
  } else if(mediaKind === MediaKind.DOCUMENT && media.document) {
    const doc = media.document;
    const size = Number(doc.size) || 0;
    const mime = doc.mime_type || '';
    if(size > 0 && size <= MAX_MEDIA_BYTES && (mime.startsWith('image/') || mime.startsWith('video/') || mime.startsWith('audio/'))) {
      targetMedia = doc;
      fallbackMime = mime || 'application/octet-stream';
      fallbackName = backend.model.media.fileName(doc) || `media-${doc.id || Date.now()}`;
    }
  }

  if(!targetMedia) {
    return [];
  }

  try {
    const appDownloadManager = await bridgeState.services.getAppDownloadManager();
    if(!appDownloadManager || typeof appDownloadManager.downloadMedia !== 'function') {
      return [];
    }
    const downloadPromise = appDownloadManager.downloadMedia({media: targetMedia, thumb});
    const blob = await Promise.race([
      downloadPromise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('Media download timed out')), MEDIA_DOWNLOAD_TIMEOUT_MS))
    ]);
    if(!blob || (typeof blob.size === 'number' && blob.size > MAX_MEDIA_BYTES)) {
      return [];
    }
    const dataUrl = await blobToDataUrl(blob, fallbackMime);
    if(!dataUrl) {
      return [];
    }
    return [{
      name: fallbackName,
      mime: blob.type || fallbackMime,
      dataUrl,
      size: typeof blob.size === 'number' ? blob.size : 0
    }];
  } catch(err) {
    return [];
  }
}

export async function extractTelegramMessageShare({message, peerId, selectedText, linkUrl} = {}) {
  const cleanSelected = typeof selectedText === 'string' ? selectedText.trim() : '';
  const rawMessageText = typeof message?.message === 'string' ?
    message.message.trim() :
    (typeof message?.caption === 'string' ? message.caption.trim() : '');
  const text = cleanSelected || rawMessageText;
  const url = extractUrlFromMessage(message, linkUrl);
  const [author, files] = await Promise.all([
    resolvePeerLabel(message, peerId),
    tryExtractMessageMedia(message)
  ]);

  const kind = inferShareKind({text, url, files});

  return {
    source: 'telegram',
    kind,
    text,
    url,
    title: message?.media?.webpage?.title || author || '',
    author,
    files,
    meta: {
      peerId: peerId ?? message?.peerId,
      messageId: message?.id
    }
  };
}

export async function shareTelegramMessageTo(target, context = {}) {
  const normalizedTarget = isValidMode(target) ? target : 'x';
  const extracted = await extractTelegramMessageShare(context);
  return multimodalController.share({
    ...extracted,
    source: 'telegram',
    target: normalizedTarget,
    switchTab: context.switchTab !== false,
    openIntent: context.openIntent
  });
}

async function openMediaOrPrefill(appImManager, composedText, files) {
  const chat = appImManager?.chat;
  if(composedText && chat?.input && typeof chat.input.setInputValue === 'function') {
    chat.input.setInputValue(composedText, false, true);
  }
  if(files.length && chat) {
    const {
      PopupElement,
      PopupNewMedia,
      MEDIA_MIME_TYPES_SUPPORTED,
      getFileMimeType,
      isConvertibleMov
    } = await bridgeState.services.getPopupDeps();
    const foundMedia = files.some((file) => MEDIA_MIME_TYPES_SUPPORTED.has(getFileMimeType(file)) || isConvertibleMov(file));
    PopupElement.createPopup(PopupNewMedia, chat, files, foundMedia ? 'media' : 'document');
    return 'media-popup';
  }
  return 'draft';
}

export async function receiveShareInTelegram(payload = {}, options = {}) {
  const files = Array.isArray(payload.files) ?
    payload.files.map((descriptor, idx) => dataUrlToFile(descriptor, idx)).filter(Boolean) :
    [];
  const composedText = composeShareText(payload.text, payload.url);

  if(options.switchMode !== false && multimodalController.getState().activeMode !== 'telegram') {
    await multimodalController.switchMode('telegram');
  }

  const appImManager = await bridgeState.services.getAppImManager();

  if(options.peerId !== undefined && options.peerId !== null) {
    if(options.autoSend === true && !files.length && composedText) {
      const rootScope = await bridgeState.services.getRootScope();
      await requireDelivery(backend.messages.sendText({
        peerId: options.peerId,
        text: composedText,
        threadId: options.threadId
      }));
      return {
        delivered: true,
        mode: 'sent',
        peerId: options.peerId,
        text: composedText
      };
    }

    await appImManager.setInnerPeer({
      peerId: options.peerId,
      threadId: options.threadId,
      monoforumThreadId: options.monoforumThreadId,
      text: composedText
    });
    const mode = await openMediaOrPrefill(appImManager, composedText, files);
    return {
      delivered: true,
      mode,
      peerId: options.peerId,
      text: composedText,
      fileCount: files.length
    };
  }

  if(options.delivery === 'active-chat' && appImManager?.chat?.peerId) {
    const mode = await openMediaOrPrefill(appImManager, composedText, files);
    return {
      delivered: true,
      mode: mode === 'draft' ? 'active-chat' : mode,
      peerId: appImManager.chat.peerId,
      text: composedText,
      fileCount: files.length
    };
  }

  const showSharingPicker2Popup = await bridgeState.services.getSharingPicker();
  let chosen;
  try {
    chosen = await showSharingPicker2Popup(options.pickerOptions);
  } catch(err) {
    return {
      delivered: false,
      cancelled: true
    };
  }

  if(!chosen) {
    return {
      delivered: false,
      cancelled: true
    };
  }

  const peerId = typeof chosen === 'object' ? chosen.peerId : chosen;
  const threadId = typeof chosen === 'object' ? chosen.threadId : undefined;
  const monoforumThreadId = typeof chosen === 'object' ? chosen.monoforumThreadId : undefined;

  await appImManager.setInnerPeer({
    peerId,
    threadId,
    monoforumThreadId,
    text: composedText
  });
  const mode = await openMediaOrPrefill(appImManager, composedText, files);

  return {
    delivered: true,
    mode,
    peerId,
    threadId,
    monoforumThreadId,
    text: composedText,
    fileCount: files.length
  };
}

if(import.meta.hot) {
  import.meta.hot.accept();
}
