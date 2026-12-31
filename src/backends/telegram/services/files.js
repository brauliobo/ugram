import {
  createManagerService,
  getTelegramProxy,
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
    peekCacheContext: (media, thumbSize, key) => {
      const proxy = getTelegramProxy();
      return proxy ? proxy.getCacheContext(media, thumbSize, key) : {downloaded: 0, url: '', type: thumbSize ?? ''};
    },
    peekHasServiceWorkerDownloads: () => Boolean(getTelegramProxy()?.serviceMessagePort),
    peekIsServiceWorkerOnline: () => Boolean(getTelegramProxy()?.isServiceWorkerOnline()),
    peekStickerCachedThumb: (docId, toneIndex) => getTelegramProxy()?.getStickerCachedThumb(docId, toneIndex),
    pingServiceWorker: () =>
      requireTelegramProxy('files.pingServiceWorker').pingServiceWorkerWithIframe(),
    releaseSharedObjectURL: (payload) => {
      getTelegramProxy()?.invokeVoid?.('releaseSharedObjectURL', payload);
    },
    setSharedObjectURL: (payload) => {
      getTelegramProxy()?.invokeVoid?.('setSharedObjectURL', payload);
    },
    toggleStreamInUse: (payload) => {
      getTelegramProxy()?.serviceMessagePort?.invokeVoid('toggleStreamInUse', payload);
    },
    touchSharedObjectURLs: (urls) => {
      getTelegramProxy()?.invokeVoid?.('touchSharedObjectURLs', urls);
    },
    updateObjectURLPins: (updates) => {
      getTelegramProxy()?.invokeVoid?.('updateObjectURLPins', updates);
    }
  });
}
