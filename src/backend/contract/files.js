export const filesContract = Object.freeze({
  domain: 'files',
  capability: 'core',
  methods: Object.freeze([
    'cancelDownload',
    'clearColoredStickerThumbs',
    'deleteCacheContext',
    'download',
    'downloadDoc',
    'downloadMedia',
    'downloadMediaURL',
    'downloadMediaVoid',
    'fixChromiumMp4',
    'getAltDocsByDocument',
    'getCacheContext',
    'getDoc',
    'getPhoto',
    'getStickerCachedThumb',
    'getUserPhotos',
    'invalidateMediaURL',
    'isDownloading',
    'prepareWallPaperUpload',
    'saveStickerPreview',
    'saveWebPConvertedStrippedThumb',
    'setQueueId',
    'upload',
    'uploadWallPaper'
  ])
});
