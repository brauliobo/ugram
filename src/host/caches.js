import {hostOperations, requireHostProxy} from '@/host/runtime';

export const caches = Object.freeze({
  clearByNames(names) {
    return requireHostProxy('caches.clearByNames').clearCacheStoragesByNames(names);
  },
  clearColoredStickerThumbs() {
    return hostOperations.caches.clearColoredStickerThumbs();
  },
  deleteThumbContext(media, thumbSize, key) {
    return hostOperations.caches.deleteThumbContext(media, thumbSize, key);
  },
  fixChromiumMp4(src) {
    return hostOperations.caches.fixChromiumMp4(src);
  },
  getStickerThumb(docId, toneIndex) {
    return hostOperations.caches.getStickerThumb(docId, toneIndex);
  },
  getThumbContext(media, thumbSize, key) {
    return hostOperations.caches.getThumbContext(media, thumbSize, key);
  },
  invalidateAvatar(peerId, size, failedUrl, options) {
    return requireHostProxy('caches.invalidateAvatar').invalidateAvatar(peerId, size, failedUrl, options);
  },
  invalidateThumbUrl(media, thumbSize, failedUrl, options) {
    return requireHostProxy('caches.invalidateThumbUrl').invalidateThumbURL(media, thumbSize, failedUrl, options);
  },
  loadAvatar(peerId, photo, size, accountNumber) {
    return requireHostProxy('caches.loadAvatar').loadAvatar(peerId, photo, size, accountNumber);
  },
  peekStickerThumb(docId, toneIndex) {
    return requireHostProxy('caches.peekStickerThumb').getStickerCachedThumb(docId, toneIndex);
  },
  peekThumbContext(media, thumbSize, key) {
    return requireHostProxy('caches.peekThumbContext').getCacheContext(media, thumbSize, key);
  },
  saveStickerThumb(docId, blob, width, height, toneIndex) {
    return hostOperations.caches.saveStickerThumb(docId, blob, width, height, toneIndex);
  },
  saveStrippedThumb(docId, bytes) {
    return hostOperations.caches.saveStrippedThumb(docId, bytes);
  }
});

export default caches;
