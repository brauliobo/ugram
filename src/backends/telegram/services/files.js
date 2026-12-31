import {createManagerService} from '../transport';

export const filesBindings = Object.freeze({
  cancelDownload: ['apiFileManager', 'cancelDownload'],
  clearColoredStickerThumbs: ['thumbsStorage', 'clearColoredStickerThumbs'],
  deleteCacheContext: ['thumbsStorage', 'deleteCacheContext'],
  download: ['apiFileManager', 'download'],
  downloadDoc: ['appDocsManager', 'downloadDoc'],
  downloadMedia: ['apiFileManager', 'downloadMedia'],
  downloadMediaURL: ['apiFileManager', 'downloadMediaURL'],
  downloadMediaVoid: ['apiFileManager', 'downloadMediaVoid'],
  fixChromiumMp4: ['appDocsManager', 'fixChromiumMp4'],
  getAltDocsByDocument: ['appDocsManager', 'getAltDocsByDocument'],
  getCacheContext: ['thumbsStorage', 'getCacheContext'],
  getDoc: ['appDocsManager', 'getDoc'],
  getPhoto: ['appPhotosManager', 'getPhoto'],
  getStickerCachedThumb: ['thumbsStorage', 'getStickerCachedThumb'],
  getUserPhotos: ['appPhotosManager', 'getUserPhotos'],
  invalidateMediaURL: ['apiFileManager', 'invalidateMediaURL'],
  isDownloading: ['apiFileManager', 'isDownloading'],
  prepareWallPaperUpload: ['appDocsManager', 'prepareWallPaperUpload'],
  saveStickerPreview: ['thumbsStorage', 'saveStickerPreview'],
  saveWebPConvertedStrippedThumb: ['appDocsManager', 'saveWebPConvertedStrippedThumb'],
  setQueueId: ['apiFileManager', 'setQueueId'],
  upload: ['apiFileManager', 'upload'],
  uploadWallPaper: ['appDocsManager', 'uploadWallPaper']
});

export function createFilesService(context) {
  return createManagerService(filesBindings, context);
}
