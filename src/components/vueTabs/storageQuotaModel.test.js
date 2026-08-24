var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { cachedFilesStorageName, cachedVideoChunksStorageNames, watchedCachedStorageNames } from '@lib/constants';
import { collectCachedFilesSizes, collectCachedVideoStreamChunksSize, getCacheSizeOptions, getInitialCacheSizeIdx, getInitialCacheTimeIdx } from '@components/vueTabs/storageQuotaModel';
import { createStorageQuotaController } from '@/vue/settings/storageQuotaController';
function response(size, contentType) {
    return { headers: new Headers({ 'Content-Length': String(size), 'Content-Type': contentType }) };
}
function createStorageFactory() {
    const responses = new Map([
        [cachedFilesStorageName, [
                response(10, 'image/png'),
                response(20, 'video/mp4'),
                response(30, 'application/json'),
                response(40, 'application/octet-stream')
            ]],
        ...cachedVideoChunksStorageNames.map((name, index) => [name, [response(index + 1, 'video/mp4')]])
    ]);
    const forgotten = [];
    const createStorage = (name) => ({
        minimalBlockingIterateResponses: (callback) => __awaiter(this, void 0, void 0, function* () {
            for (const item of responses.get(name) || [])
                yield callback({ response: item });
        }),
        forget: () => forgotten.push(name)
    });
    return { createStorage, forgotten };
}
describe('storageQuotaModel', () => {
    it('collects cached files by content type and stream chunks across storages', () => __awaiter(void 0, void 0, void 0, function* () {
        const { createStorage, forgotten } = createStorageFactory();
        yield expect(collectCachedFilesSizes(createStorage)).resolves.toEqual({
            totalSize: 100,
            collectedSizeByTypes: { images: 10, videos: 20, stickers: 30, other: 40 }
        });
        yield expect(collectCachedVideoStreamChunksSize(createStorage)).resolves.toBe(6);
        expect(forgotten).toEqual([cachedFilesStorageName, ...cachedVideoChunksStorageNames]);
    }));
    it('maps persisted cache limits to the same selectable controls', () => {
        const options = getCacheSizeOptions();
        expect(getInitialCacheTimeIdx(0)).toBe(0);
        expect(getInitialCacheTimeIdx(60 * 60 * 24 * 3)).toBe(2);
        expect(getInitialCacheSizeIdx(0, options)).toBe(options.length - 1);
        expect(getInitialCacheSizeIdx(200 * 1024 * 1024, options)).toBe(1);
    });
    it('keeps clear operations behind the cache abstraction and disposes listeners', () => __awaiter(void 0, void 0, void 0, function* () {
        const { createStorage } = createStorageFactory();
        const clearCacheStoragesByNames = vi.fn().mockResolvedValue(undefined);
        const confirm = vi.fn().mockResolvedValue(true);
        const controller = createStorageQuotaController({ confirm, clearCacheStoragesByNames, createStorage });
        const listener = vi.fn();
        controller.subscribe(listener);
        yield controller.load();
        yield controller.clearCachedFiles();
        yield controller.clearCachedVideoStreamChunks();
        yield controller.clearAllCachedData();
        expect(clearCacheStoragesByNames).toHaveBeenNthCalledWith(1, [cachedFilesStorageName]);
        expect(clearCacheStoragesByNames).toHaveBeenNthCalledWith(2, cachedVideoChunksStorageNames);
        expect(clearCacheStoragesByNames).toHaveBeenNthCalledWith(3, watchedCachedStorageNames);
        expect(confirm).toHaveBeenCalledTimes(3);
        const callsBeforeDispose = listener.mock.calls.length;
        controller.dispose();
        yield controller.load();
        expect(listener).toHaveBeenCalledTimes(callsBeforeDispose);
    }));
});
