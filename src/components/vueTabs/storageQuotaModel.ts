import DEBUG from '@config/debug';
import formatBytes from '@helpers/formatBytes';
import {DurationType} from '@helpers/formatDuration';
import {cachedFilesStorageName, cachedVideoChunksStorageNames, HTTPHeaderNames, oneDayInSeconds, oneMonthInSeconds, oneWeekInSeconds, oneYearInSeconds} from '@lib/constants';
import CacheStorageController, {type CacheStorageDbName} from '@lib/files/cacheStorage';

export const decimalsForFormatBytes = 1;

export type CollectedCategory = 'images' | 'videos' | 'stickers' | 'other';

export type CollectedCachedFilesSizes = {
  totalSize: number,
  collectedSizeByTypes: Record<CollectedCategory, number>
};

export type StorageQuotaControls = {
  save: () => Promise<void>
};

export type CacheStorageReader = {
  minimalBlockingIterateResponses: (callback: (args: {response: Response}) => void | Promise<void>) => Promise<void>,
  forget: () => void
};

export type CacheStorageReaderFactory = (name: CacheStorageDbName) => CacheStorageReader;

export type CacheTimeOption = {
  value: number,
  duration: number,
  type: DurationType
};

const mb = 1024 * 1024;
const gb = mb * 1024;
const haveSmallSize = false && DEBUG;

export const cacheTimeOptions: CacheTimeOption[] = [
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

export function getCacheSizeOptions(): number[] {
  return [
    ...(haveSmallSize ? [10 * mb] : []),
    100 * mb,
    200 * mb,
    300 * mb,
    400 * mb,
    500 * mb,
    600 * mb,
    700 * mb,
    800 * mb,
    900 * mb,
    1 * gb,
    2 * gb,
    3 * gb,
    4 * gb,
    5 * gb,
    6 * gb,
    7 * gb,
    8 * gb,
    9 * gb,
    10 * gb,
    0
  ];
}

export function getInitialCacheTimeIdx(cacheTTL: number) {
  const value = cacheTTL || 0;
  let foundIdx = 0;
  for(let i = 1; i < cacheTimeOptions.length; i++) {
    if(cacheTimeOptions[i].value <= value) foundIdx = i;
  }

  return foundIdx;
}

export function getInitialCacheSizeIdx(cacheSize: number, options = getCacheSizeOptions()) {
  const value = cacheSize || 0;
  if(value === 0) return options.length - 1;

  let foundIdx = 0;
  for(let i = 1; i < options.length - 1; i++) {
    if(options[i] <= value) foundIdx = i;
  }

  return foundIdx;
}

export function formatCacheSize(size: number) {
  return formatBytes(size, decimalsForFormatBytes);
}

export function formatKnownCacheSize(size: number | null | undefined) {
  return typeof size === 'number' ? formatCacheSize(size) : null;
}

export function getZeroedCollectedCachedFilesSizes(): CollectedCachedFilesSizes {
  return {
    totalSize: 0,
    collectedSizeByTypes: {
      images: 0,
      videos: 0,
      stickers: 0,
      other: 0
    }
  };
}

export function getContentSizeFromHeaders(headers: Headers): number {
  const contentSize = parseInt(headers.get(HTTPHeaderNames.contentLength) || '0');
  return contentSize || 0;
}

export async function collectCachedFilesSizes(
  createStorage: CacheStorageReaderFactory = (name) => new CacheStorageController(name)
): Promise<CollectedCachedFilesSizes> {
  const collectedSizeByTypes = getZeroedCollectedCachedFilesSizes().collectedSizeByTypes;
  let totalSize = 0;
  const storage = createStorage(cachedFilesStorageName);

  await storage.minimalBlockingIterateResponses(({response}) => {
    const contentSize = getContentSizeFromHeaders(response.headers);
    if(!contentSize) return;

    const contentType = response.headers.get('content-type');
    const category: CollectedCategory =
      contentType?.startsWith('image/') ? 'images' :
        contentType?.startsWith('video/') ? 'videos' :
          contentType?.startsWith('application/json') ? 'stickers' : 'other';

    collectedSizeByTypes[category] += contentSize;
    totalSize += contentSize;
  }).finally(() => {
    storage.forget();
  });

  return {totalSize, collectedSizeByTypes};
}

export async function collectCachedVideoStreamChunksSize(
  createStorage: CacheStorageReaderFactory = (name) => new CacheStorageController(name)
) {
  let totalSize = 0;

  for(const storageName of cachedVideoChunksStorageNames) {
    const storage = createStorage(storageName);
    await storage.minimalBlockingIterateResponses(({response}) => {
      totalSize += getContentSizeFromHeaders(response.headers);
    }).finally(() => {
      storage.forget();
    });
  }

  return totalSize;
}
