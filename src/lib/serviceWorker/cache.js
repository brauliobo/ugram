var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import pause from '@helpers/schedulers/pause';
const ctx = self;
export const CACHE_ASSETS_NAME = 'cachedAssets';
function isCorrectResponse(response) {
    return response.ok && response.status === 200;
}
function timeoutRace(promise) {
    return Promise.race([
        promise,
        pause(10000).then(() => Promise.reject())
    ]);
}
export function requestCache(event) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            // const cache = await ctx.caches.open(CACHE_ASSETS_NAME);
            const cache = yield timeoutRace(ctx.caches.open(CACHE_ASSETS_NAME));
            const file = yield timeoutRace(cache.match(event.request, { ignoreVary: true }));
            if (file && isCorrectResponse(file)) {
                return file;
            }
            const headers = { 'Vary': '*' };
            let response = yield fetch(event.request, { headers });
            if (isCorrectResponse(response)) {
                cache.put(event.request, response.clone());
            }
            else if (response.status === 304) { // possible fix for 304 in Safari
                const url = event.request.url.replace(/\?.+$/, '') + '?' + (Math.random() * 100000 | 0);
                response = yield fetch(url, { headers });
                if (isCorrectResponse(response)) {
                    cache.put(event.request, response.clone());
                }
            }
            return response;
        }
        catch (err) {
            return fetch(event.request);
        }
    });
}
