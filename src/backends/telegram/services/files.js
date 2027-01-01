import {
  createManagerService,
  requireTelegramProxy
} from '../transport';

export const filesBindings = Object.freeze({
  cancelDownload: ['apiFileManager', 'cancelDownload'],
  clearColoredStickerThumbs: ['thumbsStorage', 'clearColoredStickerThumbs'],
  deleteCacheContext: ['thumbsStorage', 'deleteCacheContext'],
  download: ['apiFileManager', 'download'],
  downloadDoc: ['appDocsManager', 'downloadDoc'],
  downloadMedia: ['apiFileManager', 'downloadMedia'],
  getMediaUrl: ['apiFileManager', 'downloadMediaURL'],
  downloadMediaVoid: ['apiFileManager', 'downloadMediaVoid'],
  fixChromiumMp4: ['appDocsManager', 'fixChromiumMp4'],
  getAltDocuments: ['appDocsManager', 'getAltDocsByDocument'],
  getCacheContext: ['thumbsStorage', 'getCacheContext'],
  getDoc: ['appDocsManager', 'getDoc'],
  getPhoto: ['appPhotosManager', 'getPhoto'],
  getStickerCachedThumb: ['thumbsStorage', 'getStickerCachedThumb'],
  getUserPhotos: ['appPhotosManager', 'getUserPhotos'],
  isDownloading: ['apiFileManager', 'isDownloading'],
  prepareWallPaperUpload: ['appDocsManager', 'prepareWallPaperUpload'],
  saveStickerPreview: ['thumbsStorage', 'saveStickerPreview'],
  saveWebPConvertedStrippedThumb: ['appDocsManager', 'saveWebPConvertedStrippedThumb'],
  upload: ['apiFileManager', 'upload'],
  uploadWallPaper: ['appDocsManager', 'uploadWallPaper']
});

export function createFilesService(context) {
  const service = createManagerService(filesBindings, context);
  return Object.assign(service, {
    clearCacheStoragesByNames: (names) =>
      requireTelegramProxy('files.clearCacheStoragesByNames').clearCacheStoragesByNames(names),
    invalidateThumbURL: (media, thumbSize, failedUrl, options) =>
      requireTelegramProxy('files.invalidateThumbURL').invalidateThumbURL(media, thumbSize, failedUrl, options),
    peekCacheContext: (media, thumbSize, key) =>
      requireTelegramProxy('files.peekCacheContext').getCacheContext(media, thumbSize, key),
    peekStickerCachedThumb: (docId, toneIndex) =>
      requireTelegramProxy('files.peekStickerCachedThumb').getStickerCachedThumb(docId, toneIndex)
  });
}
