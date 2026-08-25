import DEBUG from '@config/debug';
import formatBytesPure from '@helpers/formatBytesPure';
import {DurationType} from '@helpers/formatDuration';
import {
  cachedFilesStorageName,
  cachedVideoChunksStorageNames,
  HTTPHeaderNames,
  oneDayInSeconds,
  oneMonthInSeconds,
  oneWeekInSeconds,
  oneYearInSeconds
} from '@lib/constants';
import CacheStorageController from '@lib/files/cacheStorage';

export const decimalsForFormatBytes = 1;

const mb = 1024 * 1024;
const gb = mb * 1024;
const haveSmallSize = false && DEBUG;

export const cacheTimeOptions = [
  {value: oneDayInSeconds, duration: 1, type: DurationType.Days},
  {value: oneDayInSeconds * 2, duration: 2, type: DurationType.Days},
  {value: oneDayInSeconds * 3, duration: 3, type: DurationType.Days},
  {value: oneDayInSeconds * 4, duration: 4, type: DurationType.Days},
  {value: oneDayInSeconds * 5, duration: 5, type: DurationType.Days},
  {value: oneDayInSeconds * 6, duration: 6, type: DurationType.Days},
  {value: oneWeekInSeconds, duration: 1, type: DurationType.Weeks},
  {value: oneWeekInSeconds * 2, duration: 2, type: DurationType.Weeks},
  {value: oneWeekInSeconds * 3, duration: 3, type: DurationType.Weeks},
  {value: oneMonthInSeconds, duration: 1, type: DurationType.Months},
  {value: oneMonthInSeconds * 2, duration: 2, type: DurationType.Months},
  {value: oneMonthInSeconds * 3, duration: 3, type: DurationType.Months},
  {value: oneMonthInSeconds * 4, duration: 4, type: DurationType.Months},
  {value: oneMonthInSeconds * 5, duration: 5, type: DurationType.Months},
  {value: oneMonthInSeconds * 6, duration: 6, type: DurationType.Months},
  {value: oneYearInSeconds, duration: 1, type: DurationType.Years}
];

export function getCacheSizeOptions() {
  return [
    ...(haveSmallSize ? [10 * mb] : []),
    100 * mb, 200 * mb, 300 * mb, 400 * mb, 500 * mb,
    600 * mb, 700 * mb, 800 * mb, 900 * mb,
    1 * gb, 2 * gb, 3 * gb, 4 * gb, 5 * gb,
    6 * gb, 7 * gb, 8 * gb, 9 * gb, 10 * gb,
    0
  ];
}

export function getInitialCacheTimeIdx(cacheTTL) {
  const value = cacheTTL || 0;
  let foundIdx = 0;
  for(let index = 1; index < cacheTimeOptions.length; index++) {
    if(cacheTimeOptions[index].value <= value)
      foundIdx = index;
  }
  return foundIdx;
}

export function getInitialCacheSizeIdx(cacheSize, options = getCacheSizeOptions()) {
  const value = cacheSize || 0;
  if(value === 0)
    return options.length - 1;

  let foundIdx = 0;
  for(let index = 1; index < options.length - 1; index++) {
    if(options[index] <= value)
      foundIdx = index;
  }
  return foundIdx;
}

export function formatCacheSize(size) {
  return formatBytesPure(size, decimalsForFormatBytes);
}

export function formatKnownCacheSize(size) {
  return typeof size === 'number' ? formatCacheSize(size) : null;
}

export function getZeroedCollectedCachedFilesSizes() {
  return {
    totalSize: 0,
    collectedSizeByTypes: {images: 0, videos: 0, stickers: 0, other: 0}
  };
}

export function getContentSizeFromHeaders(headers) {
  const contentSize = Number.parseInt(headers.get(HTTPHeaderNames.contentLength) || '0', 10);
  return contentSize || 0;
}

export async function collectCachedFilesSizes(createStorage = name => new CacheStorageController(name)) {
  const collectedSizeByTypes = getZeroedCollectedCachedFilesSizes().collectedSizeByTypes;
  let totalSize = 0;
  const storage = createStorage(cachedFilesStorageName);

  try {
    await storage.minimalBlockingIterateResponses(({response}) => {
      const contentSize = getContentSizeFromHeaders(response.headers);
      if(!contentSize)
        return;

      const contentType = response.headers.get('content-type');
      const category = contentType?.startsWith('image/') ? 'images' :
        contentType?.startsWith('video/') ? 'videos' :
        contentType?.startsWith('application/json') ? 'stickers' : 'other';
      collectedSizeByTypes[category] += contentSize;
      totalSize += contentSize;
    });
  }
  finally {
    storage.forget();
  }

  return {totalSize, collectedSizeByTypes};
}

export async function collectCachedVideoStreamChunksSize(createStorage = name => new CacheStorageController(name)) {
  let totalSize = 0;
  for(const storageName of cachedVideoChunksStorageNames) {
    const storage = createStorage(storageName);
    try {
      await storage.minimalBlockingIterateResponses(({response}) => {
        totalSize += getContentSizeFromHeaders(response.headers);
      });
    }
    finally {
      storage.forget();
    }
  }
  return totalSize;
}
