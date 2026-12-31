import {
  createManagerService,
  requireTelegramProxy,
  subscribeTelegramServicePortEvent,
  subscribeTelegramSharedObjectURLUpdate
} from '../transport';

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
  const service = createManagerService(filesBindings, context);
  return Object.assign(service, {
    clearCacheStoragesByNames: (names) =>
      requireTelegramProxy('files.clearCacheStoragesByNames').clearCacheStoragesByNames(names),
    createSharedObjectURL: (payload) =>
      requireTelegramProxy('files.createSharedObjectURL').invoke('createSharedObjectURL', payload),
    invalidateThumbURL: (media, thumbSize, failedUrl, options) =>
      requireTelegramProxy('files.invalidateThumbURL').invalidateThumbURL(media, thumbSize, failedUrl, options),
    onDownloadRequestReceived: (listener) =>
      subscribeTelegramServicePortEvent('downloadRequestReceived', listener),
    onSharedObjectURLUpdated: (listener) =>
      subscribeTelegramSharedObjectURLUpdate(listener),
    peekCacheContext: (media, thumbSize, key) =>
      requireTelegramProxy('files.peekCacheContext').getCacheContext(media, thumbSize, key),
    peekHasServiceWorkerDownloads: () =>
      Boolean(requireTelegramProxy('files.peekHasServiceWorkerDownloads').serviceMessagePort),
    peekIsServiceWorkerOnline: () =>
      requireTelegramProxy('files.peekIsServiceWorkerOnline').isServiceWorkerOnline(),
    peekStickerCachedThumb: (docId, toneIndex) =>
      requireTelegramProxy('files.peekStickerCachedThumb').getStickerCachedThumb(docId, toneIndex),
    pingServiceWorker: () =>
      requireTelegramProxy('files.pingServiceWorker').pingServiceWorkerWithIframe(),
    releaseSharedObjectURL: (payload) => {
      requireTelegramProxy('files.releaseSharedObjectURL').invokeVoid('releaseSharedObjectURL', payload);
    },
    setSharedObjectURL: (payload) => {
      requireTelegramProxy('files.setSharedObjectURL').invokeVoid('setSharedObjectURL', payload);
    },
    toggleStreamInUse: (payload) => {
      requireTelegramProxy('files.toggleStreamInUse').serviceMessagePort.invokeVoid('toggleStreamInUse', payload);
    },
    touchSharedObjectURLs: (urls) => {
      requireTelegramProxy('files.touchSharedObjectURLs').invokeVoid('touchSharedObjectURLs', urls);
    },
    updateObjectURLPins: (updates) => {
      requireTelegramProxy('files.updateObjectURLPins').invokeVoid('updateObjectURLPins', updates);
    }
  });
}
