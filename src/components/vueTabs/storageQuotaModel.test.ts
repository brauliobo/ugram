import {cachedFilesStorageName, cachedVideoChunksStorageNames, watchedCachedStorageNames} from '@lib/constants';
import type {CacheStorageDbName} from '@lib/files/cacheStorage';
import {
  collectCachedFilesSizes,
  collectCachedVideoStreamChunksSize,
  getCacheSizeOptions,
  getInitialCacheSizeIdx,
  getInitialCacheTimeIdx
} from '@components/vueTabs/storageQuotaModel';
import {createStorageQuotaController} from '@/vue/settings/storageQuotaController';

function response(size: number, contentType: string) {
  return {headers: new Headers({'Content-Length': String(size), 'Content-Type': contentType})} as Response;
}

function createStorageFactory() {
  const responses = new Map<string, Response[]>([
    [cachedFilesStorageName, [
      response(10, 'image/png'),
      response(20, 'video/mp4'),
      response(30, 'application/json'),
      response(40, 'application/octet-stream')
    ]],
    ...cachedVideoChunksStorageNames.map((name, index) => [name, [response(index + 1, 'video/mp4')]] as [string, Response[]])
  ]);
  const forgotten: string[] = [];
  const createStorage = (name: CacheStorageDbName) => ({
    minimalBlockingIterateResponses: async(callback: (args: {response: Response}) => void | Promise<void>) => {
      for(const item of responses.get(name) || []) await callback({response: item});
    },
    forget: () => forgotten.push(name)
  });

  return {createStorage, forgotten};
}

describe('storageQuotaModel', () => {
  it('collects cached files by content type and stream chunks across storages', async() => {
    const {createStorage, forgotten} = createStorageFactory();

    await expect(collectCachedFilesSizes(createStorage)).resolves.toEqual({
      totalSize: 100,
      collectedSizeByTypes: {images: 10, videos: 20, stickers: 30, other: 40}
    });
    await expect(collectCachedVideoStreamChunksSize(createStorage)).resolves.toBe(6);
    expect(forgotten).toEqual([cachedFilesStorageName, ...cachedVideoChunksStorageNames]);
  });

  it('maps persisted cache limits to the same selectable controls', () => {
    const options = getCacheSizeOptions();
    expect(getInitialCacheTimeIdx(0)).toBe(0);
    expect(getInitialCacheTimeIdx(60 * 60 * 24 * 3)).toBe(2);
    expect(getInitialCacheSizeIdx(0, options)).toBe(options.length - 1);
    expect(getInitialCacheSizeIdx(200 * 1024 * 1024, options)).toBe(1);
  });

  it('keeps clear operations behind the cache abstraction and disposes listeners', async() => {
    const {createStorage} = createStorageFactory();
    const clearCacheStoragesByNames = vi.fn().mockResolvedValue(undefined);
    const confirm = vi.fn().mockResolvedValue(true);
    const controller = createStorageQuotaController({confirm, clearCacheStoragesByNames, createStorage});
    const listener = vi.fn();
    controller.subscribe(listener);

    await controller.load();
    await controller.clearCachedFiles();
    await controller.clearCachedVideoStreamChunks();
    await controller.clearAllCachedData();

    expect(clearCacheStoragesByNames).toHaveBeenNthCalledWith(1, [cachedFilesStorageName]);
    expect(clearCacheStoragesByNames).toHaveBeenNthCalledWith(2, cachedVideoChunksStorageNames);
    expect(clearCacheStoragesByNames).toHaveBeenNthCalledWith(3, watchedCachedStorageNames);
    expect(confirm).toHaveBeenCalledTimes(3);

    const callsBeforeDispose = listener.mock.calls.length;
    controller.dispose();
    await controller.load();
    expect(listener).toHaveBeenCalledTimes(callsBeforeDispose);
  });
});
