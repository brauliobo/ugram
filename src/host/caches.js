import rootScope from '@lib/rootScope';
import {requireHostProxy} from '@/host/runtime';

export const caches = Object.freeze({
  clearByNames(names) {
    return requireHostProxy('caches.clearByNames').clearCacheStoragesByNames(names);
  },
  clearColoredStickerThumbs() {
    return rootScope.managers.thumbsStorage.clearColoredStickerThumbs();
  },
  deleteThumbContext(media, thumbSize, key) {
    return rootScope.managers.thumbsStorage.deleteCacheContext(media, thumbSize, key);
  },
  fixChromiumMp4(src) {
    return rootScope.managers.appDocsManager.fixChromiumMp4(src);
  },
  getStickerThumb(docId, toneIndex) {
    return rootScope.managers.thumbsStorage.getStickerCachedThumb(docId, toneIndex);
  },
  getThumbContext(media, thumbSize, key) {
    return rootScope.managers.thumbsStorage.getCacheContext(media, thumbSize, key);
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
    return rootScope.managers.thumbsStorage.saveStickerPreview(docId, blob, width, height, toneIndex);
  },
  saveStrippedThumb(docId, bytes) {
    return rootScope.managers.appDocsManager.saveWebPConvertedStrippedThumb(docId, bytes);
  }
});

export default caches;
