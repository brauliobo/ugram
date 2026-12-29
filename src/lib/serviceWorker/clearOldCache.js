import DEBUG from '@config/debug';
import formatBytesPure from '@helpers/formatBytesPure';
import pause from '@helpers/schedulers/pause';
import commonStateStorage from '@lib/commonStateStorage';
import {HTTPHeaderNames, oneMonthInSeconds, watchedCachedStorageNames} from '@lib/constants';
import CacheStorageController from '@lib/files/cacheStorage';
import {logger} from '@lib/logger';
export const log = logger('SW-clear-old-cache');
export function isPersistentIconOrAvatarRequest(request) {
    const rawUrl = typeof request === 'string' ? request : request?.url;
    if(!rawUrl) {
        return false;
    }
    let pathname = rawUrl;
    try {
        pathname = new URL(rawUrl, 'https://localhost').pathname;
    } catch(_error) {
        // Fallback to raw string check
    }
    return pathname.startsWith('/peerPhoto_') || pathname.startsWith('/stickerSetThumb_');
}
export async function clearOldCacheInWatchedStorages({onStorageError}) {
    var _b;
    const settings = await commonStateStorage.get('settings');
    const cacheTTLSeconds = settings === null || settings === void 0 ? void 0 : settings.cacheTTL;
    if(typeof cacheTTLSeconds !== 'number' || !cacheTTLSeconds)
        return;
    const nowSeconds = Math.floor(Date.now() / 1000);
    const referenceTimeSeconds = nowSeconds - cacheTTLSeconds;
    const iconReferenceTimeSeconds = nowSeconds - Math.max(cacheTTLSeconds, oneMonthInSeconds);
    log({referenceTimeSeconds, iconReferenceTimeSeconds, cacheTTLSeconds});
    const collectedResponses = [];
    let totalSize = 0;
    for(const storageName of watchedCachedStorageNames) {
        const cacheStorage = new CacheStorageController(storageName);
        log(`iterating ${storageName}`);
        let caughtError;
        const collectedForThisStorage = [];
        try {
            await cacheStorage.minimalBlockingIterateResponses(async({request, cache, response}) => {
                const cachedTimeSeconds = parseInt(response.headers.get(HTTPHeaderNames.cachedTime)) || 0;
                const isPersistentIcon = isPersistentIconOrAvatarRequest(request);
                const cutoffSeconds = isPersistentIcon ? iconReferenceTimeSeconds : referenceTimeSeconds;
                if(cachedTimeSeconds < cutoffSeconds) { // drops existing entries with no time header
                    log(`deleteing cache from ${storageName}:`, request.url, {cachedTimeSeconds, cutoffSeconds});
                    await cache.delete(request);
                }
                else {
                    const contentLength = parseInt(response.headers.get(HTTPHeaderNames.contentLength)) || 0;
                    totalSize += contentLength;
                    collectedForThisStorage.push({
                        request,
                        response,
                        timeSeconds: cachedTimeSeconds,
                        size: contentLength,
                        storageName,
                        isPersistentIcon
                    });
                }
            });
            // Pushes when all operations we're successful, otherwise nukes the whole storage (onStorageError)
            collectedResponses.push(...collectedForThisStorage);
        }
        catch(error) {
            caughtError = error;
        }
        finally {
            cacheStorage.forget();
        }
        if(caughtError) {
            await onStorageError({
                storageName,
                error: caughtError
            });
        }
    }
    const cacheMaxSize = settings === null || settings === void 0 ? void 0 : settings.cacheSize;
    if(!cacheMaxSize)
        return; // 0 => no limit
    log(`Total size before deletion: ${formatBytesPure(totalSize)}, Max size: ${formatBytesPure(cacheMaxSize)}`);
    // Evict bulky regular media/stream chunks first; preserve tiny avatars and icon thumbs unless quota requires it.
    collectedResponses.sort((a, b) => {
        if(a.isPersistentIcon !== b.isPersistentIcon) {
            return a.isPersistentIcon ? 1 : -1;
        }
        return a.timeSeconds - b.timeSeconds;
    });
    const toBeDeleted = new Map([
        ['cachedFiles', []],
        ['cachedStreamChunks', []],
        ['cachedHlsStreamChunks', []],
        ['cachedHlsQualityFiles', []]
    ]);
    for(const collectedResponse of collectedResponses) {
        const {size, storageName} = collectedResponse;
        if(totalSize <= cacheMaxSize)
            break;
        totalSize -= size;
        (_b = toBeDeleted.get(storageName)) === null || _b === void 0 ? void 0 : _b.push(collectedResponse);
    }
    const entries = Array.from(toBeDeleted.entries());
    const prettyLog = (collectedResponses) => collectedResponses.map(({request, size, timeSeconds}) => ({url: request.url, size: formatBytesPure(size), time: new Date(timeSeconds * 1000)}));
    // log(`Collected ${collectedResponses.length}: `, prettyLog(collectedResponses));
    // Note: we're worried about catching the error only first time when iterating, as cache.keys() can throw when there are too many entries
    await Promise.all(entries.map(async([storageName, collectedResponses]) => {
        if(!collectedResponses.length)
            return;
        log(`Deleting ${collectedResponses.length} entries from ${storageName}`, prettyLog(collectedResponses));
        const cacheStorage = new CacheStorageController(storageName);
        try {
            await cacheStorage.timeoutOperation(async(cache) => {
                await Promise.all(collectedResponses.map(({request}) => cache.delete(request)));
            });
        }
        finally {
            cacheStorage.forget();
        }
    }));
}
const seconds = 1000;
const minutes = 60 * seconds;
const haveSmallerWarmup = false && DEBUG;
const warmUpWaitTime = haveSmallerWarmup ? (3 * seconds) : (20 * seconds);
const intervalTime = 10 * minutes;
export async function watchCacheStoragesLifetime(args) {
    await pause(warmUpWaitTime); // wait some time for the app to fully initialize
    const tick = async() => {
        await clearOldCacheInWatchedStorages(args);
        setTimeout(tick, intervalTime);
};
    tick();
}
