import rootScope from '@lib/rootScope';
import {requireHostProxy} from '@/host/runtime';

export const caches = Object.freeze({
  clearByNames(names) {
    return requireHostProxy('caches.clearByNames').clearCacheStoragesByNames(names);
  },
  clearColoredStickerThumbs() {
    requireHostProxy('caches.clearColoredStickerThumbs');
    return rootScope.managers.thumbsStorage.clearColoredStickerThumbs();
  },
  deleteThumbContext(media, thumbSize, key) {
    requireHostProxy('caches.deleteThumbContext');
    return rootScope.managers.thumbsStorage.deleteCacheContext(media, thumbSize, key);
  },
  fixChromiumMp4(src) {
    requireHostProxy('caches.fixChromiumMp4');
    return rootScope.managers.appDocsManager.fixChromiumMp4(src);
  },
  getStickerThumb(docId, toneIndex) {
    requireHostProxy('caches.getStickerThumb');
    return rootScope.managers.thumbsStorage.getStickerCachedThumb(docId, toneIndex);
  },
  getThumbContext(media, thumbSize, key) {
    requireHostProxy('caches.getThumbContext');
    return rootScope.managers.thumbsStorage.getCacheContext(media, thumbSize, key);
  },
  invalidateThumbUrl(media, thumbSize, failedUrl, options) {
    return requireHostProxy('caches.invalidateThumbUrl').invalidateThumbURL(media, thumbSize, failedUrl, options);
  },
  peekStickerThumb(docId, toneIndex) {
    return requireHostProxy('caches.peekStickerThumb').getStickerCachedThumb(docId, toneIndex);
  },
  peekThumbContext(media, thumbSize, key) {
    return requireHostProxy('caches.peekThumbContext').getCacheContext(media, thumbSize, key);
  },
  saveStickerThumb(docId, blob, width, height, toneIndex) {
    requireHostProxy('caches.saveStickerThumb');
    return rootScope.managers.thumbsStorage.saveStickerPreview(docId, blob, width, height, toneIndex);
  },
  saveStrippedThumb(docId, bytes) {
    requireHostProxy('caches.saveStrippedThumb');
    return rootScope.managers.appDocsManager.saveWebPConvertedStrippedThumb(docId, bytes);
  }
});

export default caches;
