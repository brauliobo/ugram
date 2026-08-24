var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import DEBUG from '@config/debug';
import formatBytesPure from '@helpers/formatBytesPure';
import pause from '@helpers/schedulers/pause';
import commonStateStorage from '@lib/commonStateStorage';
import { HTTPHeaderNames, watchedCachedStorageNames } from '@lib/constants';
import CacheStorageController from '@lib/files/cacheStorage';
import { logger } from '@lib/logger';
export const log = logger('SW-clear-old-cache');
function clearOldCacheInWatchedStorages(_a) {
    return __awaiter(this, arguments, void 0, function* ({ onStorageError }) {
        var _b;
        const settings = yield commonStateStorage.get('settings');
        const cacheTTLSeconds = settings === null || settings === void 0 ? void 0 : settings.cacheTTL;
        if (typeof cacheTTLSeconds !== 'number' || !cacheTTLSeconds)
            return;
        const referenceTimeSeconds = Math.floor(Date.now() / 1000 - cacheTTLSeconds);
        log({ referenceTimeSeconds, cacheTTLSeconds });
        const collectedResponses = [];
        let totalSize = 0;
        for (const storageName of watchedCachedStorageNames) {
            const cacheStorage = new CacheStorageController(storageName);
            log(`iterating ${storageName}`);
            let caughtError;
            const collectedForThisStorage = [];
            try {
                yield cacheStorage.minimalBlockingIterateResponses((_a) => __awaiter(this, [_a], void 0, function* ({ request, cache, response }) {
                    const cachedTimeSeconds = parseInt(response.headers.get(HTTPHeaderNames.cachedTime)) || 0;
                    if (cachedTimeSeconds < referenceTimeSeconds) { // drops existing entries with no time header
                        log(`deleteing cache from ${storageName}:`, request.url, { cachedTimeSeconds, referenceTimeSeconds });
                        yield cache.delete(request);
                    }
                    else {
                        const contentLength = parseInt(response.headers.get(HTTPHeaderNames.contentLength)) || 0;
                        totalSize += contentLength;
                        collectedForThisStorage.push({ request, response, timeSeconds: cachedTimeSeconds, size: contentLength, storageName });
                    }
                }));
                // Pushes when all operations we're successful, otherwise nukes the whole storage (onStorageError)
                collectedResponses.push(...collectedForThisStorage);
            }
            catch (error) {
                caughtError = error;
            }
            finally {
                cacheStorage.forget();
            }
            if (caughtError) {
                yield onStorageError({
                    storageName,
                    error: caughtError
                });
            }
        }
        const cacheMaxSize = settings === null || settings === void 0 ? void 0 : settings.cacheSize;
        if (!cacheMaxSize)
            return; // 0 => no limit
        log(`Total size before deletion: ${formatBytesPure(totalSize)}, Max size: ${formatBytesPure(cacheMaxSize)}`);
        collectedResponses.sort((a, b) => a.timeSeconds - b.timeSeconds);
        const toBeDeleted = new Map([
            ['cachedFiles', []],
            ['cachedStreamChunks', []],
            ['cachedHlsStreamChunks', []],
            ['cachedHlsQualityFiles', []]
        ]);
        for (const collectedResponse of collectedResponses) {
            const { size, storageName } = collectedResponse;
            if (totalSize <= cacheMaxSize)
                break;
            totalSize -= size;
            (_b = toBeDeleted.get(storageName)) === null || _b === void 0 ? void 0 : _b.push(collectedResponse);
        }
        const entries = Array.from(toBeDeleted.entries());
        const prettyLog = (collectedResponses) => collectedResponses.map(({ request, size, timeSeconds }) => ({ url: request.url, size: formatBytesPure(size), time: new Date(timeSeconds * 1000) }));
        // log(`Collected ${collectedResponses.length}: `, prettyLog(collectedResponses));
        // Note: we're worried about catching the error only first time when iterating, as cache.keys() can throw when there are too many entries
        yield Promise.all(entries.map((_a) => __awaiter(this, [_a], void 0, function* ([storageName, collectedResponses]) {
            if (!collectedResponses.length)
                return;
            log(`Deleting ${collectedResponses.length} entries from ${storageName}`, prettyLog(collectedResponses));
            const cacheStorage = new CacheStorageController(storageName);
            try {
                yield cacheStorage.timeoutOperation((cache) => __awaiter(this, void 0, void 0, function* () {
                    yield Promise.all(collectedResponses.map(({ request }) => cache.delete(request)));
                }));
            }
            finally {
                cacheStorage.forget();
            }
        })));
    });
}
const seconds = 1000;
const minutes = 60 * seconds;
const haveSmallerWarmup = false && DEBUG;
const warmUpWaitTime = haveSmallerWarmup ? (3 * seconds) : (20 * seconds);
const intervalTime = 10 * minutes;
export function watchCacheStoragesLifetime(args) {
    return __awaiter(this, void 0, void 0, function* () {
        yield pause(warmUpWaitTime); // wait some time for the app to fully initialize
        const tick = () => __awaiter(this, void 0, void 0, function* () {
            yield clearOldCacheInWatchedStorages(args);
            setTimeout(tick, intervalTime);
        });
        tick();
    });
}
