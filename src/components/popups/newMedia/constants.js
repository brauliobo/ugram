import {SERVER_IMAGE_MIME_TYPES} from '@appManagers/constants';
import scaleMediaElement from '@helpers/canvas/scaleMediaElement';
import {makeMediaSize} from '@helpers/mediaSize';
import {renderImageFromUrlPromise} from '@helpers/dom/renderImageFromUrl';

export const MAX_WIDTH = 400 - 16;
export const PHOTO_HEAVY_BYTES = 2 * 1024 * 1024;
export const PHOTO_COMPRESSED_QUALITY = 0.9;

export function modifyMimeTypeForTelegram(mimeType) {
  return SERVER_IMAGE_MIME_TYPES.has(mimeType) ? 'image/jpeg' : mimeType;
}

export async function scaleImageForTelegram(image, mimeType, fileSize, objectURLs, convertIncompatible) {
  const PHOTO_SIDE_LIMIT = 2560;
  const isHeavyLossless = (mimeType === 'image/png' || mimeType === 'image/bmp') && fileSize > PHOTO_HEAVY_BYTES;
  const needsResize = Math.max(image.naturalWidth, image.naturalHeight) > PHOTO_SIDE_LIMIT;
  let url = image.src;
  let scaledBlob;
  if(mimeType !== 'image/gif' &&
    (needsResize || isHeavyLossless || (convertIncompatible && !SERVER_IMAGE_MIME_TYPES.has(mimeType)))) {
    const {blob} = await scaleMediaElement({
      media: image,
      boxSize: makeMediaSize(Math.min(image.naturalWidth, PHOTO_SIDE_LIMIT), Math.min(image.naturalHeight, PHOTO_SIDE_LIMIT)),
      mediaSize: makeMediaSize(image.naturalWidth, image.naturalHeight),
      mimeType: modifyMimeTypeForTelegram(mimeType),
      quality: isHeavyLossless ? PHOTO_COMPRESSED_QUALITY : undefined
    });
    scaledBlob = blob;
    objectURLs.release(url);
    url = objectURLs.create(blob);
    await renderImageFromUrlPromise(image, url);
  }
  return scaledBlob && {url, blob: scaledBlob};
}

export function wrapMediaEditorBlobInFile(cache, originalFile, editedBlob, isVideo) {
  if(cache.has(editedBlob)) {
    return cache.get(editedBlob);
  }
  let name = originalFile.name;
  const imageTypeToExtMap = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
  };
  if(isVideo) {
    name = name.replace(/\.[^.]+$/, '.mp4');
  } else if(editedBlob.type in imageTypeToExtMap) {
    const ext = '.' + imageTypeToExtMap[editedBlob.type];
    name = name.replace(/\.[^.]+$/, ext);
    if(!name.endsWith(ext)) {
      name = name.replace(/\.+$/, '') + ext;
    }
  }
  const result = new File([editedBlob], name, {type: editedBlob.type});
  cache.set(editedBlob, result);
  return result;
}
