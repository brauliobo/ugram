import {defineDomainContract, command, peek, query, subscribe} from './declare';

export const filesContract = defineDomainContract({
  domain: 'files',
  methods: {
    cancelDownload: query({feature: 'core'}),
    clearCacheStoragesByNames: command({feature: 'core'}),
    clearColoredStickerThumbs: command({feature: 'core'}),
    createSharedObjectURL: command({feature: 'core'}),
    deleteCacheContext: command({feature: 'core'}),
    download: command({feature: 'core'}),
    downloadDoc: command({feature: 'core'}),
    downloadMedia: command({feature: 'core'}),
    getMediaUrl: command({feature: 'core'}),
    downloadMediaVoid: command({feature: 'core'}),
    fixChromiumMp4: command({feature: 'core'}),
    getAltDocuments: query({feature: 'files.altMedia'}),
    getCacheContext: query({feature: 'core'}),
    getDoc: query({feature: 'files.lookup'}),
    getPhoto: query({feature: 'files.lookup'}),
    getStickerCachedThumb: query({feature: 'core'}),
    getUserPhotos: query({feature: 'profile.photos'}),
    invalidateThumbURL: command({feature: 'core'}),
    isDownloading: query({feature: 'core'}),
    onSharedObjectURLUpdated: subscribe({feature: 'core'}),
    peekCacheContext: peek({feature: 'core'}),
    peekStickerCachedThumb: peek({feature: 'core'}),
    prepareWallPaperUpload: query({feature: 'themes'}),
    releaseSharedObjectURL: command({feature: 'core'}),
    saveStickerPreview: command({feature: 'core'}),
    saveWebPConvertedStrippedThumb: command({feature: 'core'}),
    setQueueId: command({feature: 'core'}),
    setSharedObjectURL: command({feature: 'core'}),
    touchSharedObjectURLs: command({feature: 'core'}),
    updateObjectURLPins: command({feature: 'core'}),
    upload: command({feature: 'core'}),
    uploadWallPaper: command({feature: 'themes'})
  }
});
