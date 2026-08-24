var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import deferredPromise from '@helpers/cancellablePromise';
import CacheStorageController from '@lib/files/cacheStorage';
import { get500ErrorResponse } from '@lib/serviceWorker/errors';
const backgroundsCache = new CacheStorageController('cachedBackgrounds');
/**
 * Need the image element to fetch the background so the browser waits it, to avoid the background blinking when refreshing the page while the screen is locked
 */
export function onBackgroundsFetch(event) {
    const url = event.request.url.match(/backgrounds.*/)[0];
    if (!url) {
        event.respondWith(get500ErrorResponse());
        return;
    }
    const deferred = deferredPromise();
    event.respondWith(deferred);
    (() => __awaiter(this, void 0, void 0, function* () {
        const blob = yield backgroundsCache.getFile(url, 'blob');
        deferred.resolve(new Response(blob, {
            status: 200
        }));
    }))();
}
