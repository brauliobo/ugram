/*
 * The pieces every "edit the media of an existing message" entry point needs:
 * what the media editor has to be handed for a given message, and — derived
 * from that — whether the entry point may be offered at all.
 *
 * Lives outside input.js because the chat input is no longer the only way in:
 * the bubble context menu and the media viewer offer the same action.
 */

import {MAX_EDITABLE_VIDEO_SIZE} from '@components/mediaEditor/support';
import {getMediaTypeForMessage} from '@components/chat/utils';
import {renderImageFromUrlPromise} from '@helpers/dom/renderImageFromUrl';
import deferredPromise from '@helpers/cancellablePromise';
import {getFileNameByLocation} from '@backend/fileName';
import onMediaLoad from '@helpers/onMediaLoad';
import backend from '@backend';
import {MediaKind} from '@backend/model';

export function getOpenMediaPayload(media) {
  if(!media) return;
  const mediaKind = backend.model.media.kind(media);
  if(mediaKind === MediaKind.PHOTO && backend.model.media.isPhoto(media.photo)) return getOpenMediaPhotoPayload(media.photo);
  if(mediaKind === MediaKind.DOCUMENT && backend.model.media.isDocument(media.document)) return getOpenMediaVideoPayload(media.document);
}

function canEditMediaWithEditor(media) {
  return !!getOpenMediaPayload(media);
}

/**
 * Whether this message's own media can be reopened in the media editor and sent
 * back as a replacement. Photos and playable videos/gifs only — a file, a voice
 * note or an oversized video has nothing for the editor to work with.
 *
 * Says nothing about the right to edit the message itself: callers still have to
 * pass `appMessagesManager.canEditMessage`.
 */
export function canEditMessageMediaWithEditor(message) {
  return backend.supports('messages.editMedia') && getMediaTypeForMessage(message) === 'media' && canEditMediaWithEditor(message.media);
}

/** How every entry point into that flow labels itself. */
export function getEditMediaLangKey(message) {
  return backend.model.media.kind(message?.media) === MediaKind.PHOTO ? 'EditThisPhoto' : 'EditThisVideo';
}

function getOpenMediaPhotoPayload(photo) {
  const photoSizes = (photo.sizes || []).slice().filter((size) => size.w);
  photoSizes.sort((a, b) => b.size - a.size);
  const fullPhotoSize = photoSizes?.[0];

  if(!fullPhotoSize?.w || !fullPhotoSize?.h) return;

  return {
    fileName: tryGetFileName(() => getFileNameByLocation(backend.model.media.photoDownloadOptions(photo, fullPhotoSize).location)),
    mediaType: 'image',
    createCanvasSource: createImageSource,
    downloadOptions: {
      media: photo,
      thumb: fullPhotoSize
    }
  };
}

function getOpenMediaVideoPayload(document) {
  if(!document.size || document.size > MAX_EDITABLE_VIDEO_SIZE) return;

  return {
    fileName: tryGetFileName(() => backend.model.media.documentName(document) || getFileNameByLocation(backend.model.media.documentDownloadOptions(document).location)),
    mediaType: 'video',
    createCanvasSource: createVideoSource,
    downloadOptions: {
      media: document,
      thumb: undefined
    }
  };
}

async function createImageSource(url) {
  const img = new Image();
  await renderImageFromUrlPromise(img, url);
  return img;
}

async function createVideoSource(url, middleware) {
  // loaded here and not at the top so that merely ASKING whether a message can be
  // edited does not drag the video/streaming stack into the caller's bundle
  const {default: createVideo} = await import('@helpers/dom/createVideo');
  const video = createVideo({middleware});

  video.playsInline = true;
  video.src = url;
  video.controls = false;
  video.muted = true;
  video.preload = 'auto';

  const deferred = deferredPromise();
  video.requestVideoFrameCallback(() => {
    deferred.resolve();
  });

  await onMediaLoad(video);

  await deferred;

  return video;
}

export function getSourceSize(source) {
  return source instanceof HTMLVideoElement ? [source.videoWidth, source.videoHeight] : [source.naturalWidth, source.naturalHeight];
}

function tryGetFileName(fn) {
  const defaultFileName = 'edited-media';
  try {
    return fn() || defaultFileName;
  } catch{
    return 'edited-media';
  }
}
