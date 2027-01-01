export const cachedVideoChunksStorageNames = [
    'cachedStreamChunks',
    'cachedHlsStreamChunks',
    'cachedHlsQualityFiles'
];
export const cachedFilesStorageName = 'cachedFiles';
export const encryptedMediaStores = [cachedFilesStorageName, ...cachedVideoChunksStorageNames];
export const appAssetCache = 'app-build';
export const androidBuildPrefix = 'app-build-android-';
export const HTTPHeaderNames = {
    cachedTime: 'Time-Cached',
    contentLength: 'Content-Length',
    contentType: 'Content-Type'
};
export const oneHourInSeconds = 60 * 60;
export const oneDayInSeconds = 24 * 60 * 60;
export const oneWeekInSeconds = oneDayInSeconds * 7;
export const oneMonthInSeconds = oneDayInSeconds * 31;
export const oneYearInSeconds = oneDayInSeconds * 365;
