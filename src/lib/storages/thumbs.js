import { joinDeepPath } from '@helpers/object/setDeepProperty';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import { THUMB_TYPE_FULL } from '@appManagers/constants';
import generateEmptyThumb from '@lib/storages/utils/thumbs/generateEmptyThumb';
import getStickerThumbKey from '@lib/storages/utils/thumbs/getStickerThumbKey';
import getThumbKey from '@lib/storages/utils/thumbs/getThumbKey';
import { AppManager } from '@appManagers/manager';
import SharedObjectUrlCache, {SHARED_OBJECT_URL_CACHE_LIMITS} from '@lib/mainWorker/sharedObjectUrlCache';
import {isObjectURL, makeObjectUrlOwner, reconcileObjectURLCacheValue} from '@helpers/objectUrlUtils';
const thumbFullSize = THUMB_TYPE_FULL;
export default class ThumbsStorage extends AppManager {
    constructor() {
        super(...arguments);
        this.thumbsCache = {};
        this.stickerCachedThumbs = {};
        this.objectURLCache = new SharedObjectUrlCache({
            getOwner: ({key, thumbSize} = {}) => this.getCacheContextOwner(key, thumbSize),
            maxBytes: SHARED_OBJECT_URL_CACHE_LIMITS.thumbs.maxBytes,
            maxURLs: SHARED_OBJECT_URL_CACHE_LIMITS.thumbs.maxURLs,
            onEvict: ({key, thumbSize} = {}, url) => this.invalidateCacheContext(key, thumbSize, url)
        });
        this.stickerObjectURLCache = new SharedObjectUrlCache({
            getOwner: (key) => this.getStickerThumbOwner(key),
            maxBytes: SHARED_OBJECT_URL_CACHE_LIMITS.stickerThumbs.maxBytes,
            maxURLs: SHARED_OBJECT_URL_CACHE_LIMITS.stickerThumbs.maxURLs,
            onEvict: (key, url) => this.invalidateStickerThumb(key, url)
        });
    }
    getCacheContextOwner(key, thumbSize) {
        return makeObjectUrlOwner('thumb', this.getAccountNumber(), key, thumbSize);
    }
    getStickerThumbOwner(key) {
        return makeObjectUrlOwner('sticker-thumb', this.getAccountNumber(), key);
    }
    mirrorObjectURLValue(name, key, value, previousUrl) {
        MTProtoMessagePort.getInstance().invokeVoid('mirror', Object.assign(Object.assign({ name,
            key,
            value }, (previousUrl === undefined ? {} : { previousUrl })), { accountNumber: this.getAccountNumber() }));
    }
    getCacheContext(media, thumbSize = thumbFullSize, key = getThumbKey(media)) {
        /* if(media._ === 'photo' && thumbSize !== 'i') {
          thumbSize = thumbFullSize;
        } */
        var _a;
        const context = ((_a = this.thumbsCache[key]) === null || _a === void 0 ? void 0 : _a[thumbSize]) || generateEmptyThumb(thumbSize);
        if (isObjectURL(context.url)) {
            this.objectURLCache.touch({ key, thumbSize });
        }
        return context;
    }
    mirrorCacheContext(key, thumbSize, value, previousUrl) {
        this.mirrorObjectURLValue('thumbs', joinDeepPath(key, thumbSize), value, previousUrl);
    }
    mirrorStickerThumb(key, value, previousUrl) {
        this.mirrorObjectURLValue('stickerThumbs', key, value, previousUrl);
    }
    mirrorAll(port) {
        const instance = MTProtoMessagePort.getInstance();
        instance.invokeVoid('mirror', {
            name: 'thumbs',
            value: this.thumbsCache,
            accountNumber: this.getAccountNumber()
        }, port);
        instance.invokeVoid('mirror', {
            name: 'stickerThumbs',
            value: this.stickerCachedThumbs,
            accountNumber: this.getAccountNumber()
        }, port);
    }
    updateCacheContext(key, thumbSize, url, downloaded, previousUrl) {
        var _a, _b;
        var _c;
        const cache = (_a = (_c = this.thumbsCache)[key]) !== null && _a !== void 0 ? _a : (_c[key] = {});
        const cacheContext = (_b = cache[thumbSize]) !== null && _b !== void 0 ? _b : (cache[thumbSize] = generateEmptyThumb(thumbSize));
        cacheContext.url = url;
        cacheContext.downloaded = downloaded;
        this.mirrorCacheContext(key, thumbSize, cacheContext, this.forgettableURL(previousUrl));
        return cacheContext;
    }
    // * `previousUrl` in a mirror message means "this blob URL is being revoked,
    // * drop it from tab-side loaded-URL caches" — only send it when the URL
    // * really has no remaining owner (it may have been adopted by another key).
    forgettableURL(url) {
        return url && isObjectURL(url) && !this.objectURLCache.isURLOwned(url) ?
            url :
            undefined;
    }
    invalidateCacheContext(key, thumbSize, expectedUrl) {
        const cache = this.thumbsCache[key];
        const cacheContext = cache === null || cache === void 0 ? void 0 : cache[thumbSize];
        if (!cacheContext || (expectedUrl !== undefined && cacheContext.url !== expectedUrl)) {
            return;
        }
        const previousUrl = cacheContext.url;
        reconcileObjectURLCacheValue(cacheContext);
        delete cache[thumbSize];
        if (!Object.keys(cache).length) {
            delete this.thumbsCache[key];
        }
        this.mirrorCacheContext(key, thumbSize, undefined, this.forgettableURL(previousUrl));
    }
    invalidateStickerThumb(key, expectedUrl) {
        const thumb = this.stickerCachedThumbs[key];
        if (!thumb || (expectedUrl !== undefined && thumb.url !== expectedUrl)) {
            return;
        }
        const previousUrl = thumb.url;
        reconcileObjectURLCacheValue(thumb);
        delete this.stickerCachedThumbs[key];
        this.mirrorStickerThumb(key, undefined, this.forgettableURL(previousUrl));
    }
    setCacheContextURL(media, thumbSize = thumbFullSize, url, downloaded = 0, key = getThumbKey(media)) {
        const { previousUrl } = this.objectURLCache.adopt({ key, thumbSize }, url, downloaded);
        return this.updateCacheContext(key, thumbSize, url, downloaded, previousUrl);
    }
    setCacheContextBlob(media, thumbSize = thumbFullSize, blob, downloaded = 0, key = getThumbKey(media), pinned = false) {
        const { url, previousUrl } = this.objectURLCache.create({ key, thumbSize }, blob, pinned);
        return this.updateCacheContext(key, thumbSize, url, downloaded, previousUrl);
    }
    deleteCacheContext(media, thumbSize = thumbFullSize, key = getThumbKey(media)) {
        if(!this.objectURLCache.delete({key, thumbSize})) {
            this.invalidateCacheContext(key, thumbSize);
        }
    }
    invalidateMediaCacheContext(media, thumbSize = thumbFullSize, expectedUrl, key = getThumbKey(media)) {
        if(!this.objectURLCache.delete({key, thumbSize}, expectedUrl)) {
            this.invalidateCacheContext(key, thumbSize, expectedUrl);
        }
    }
    moveCacheContext(fromMedia, toMedia, fromThumbSize = thumbFullSize, toThumbSize = thumbFullSize, fromKey = getThumbKey(fromMedia), toKey = getThumbKey(toMedia)) {
        var _a;
        const cacheContext = (_a = this.thumbsCache[fromKey]) === null || _a === void 0 ? void 0 : _a[fromThumbSize];
        if (fromKey === toKey && fromThumbSize === toThumbSize) {
            if (cacheContext && isObjectURL(cacheContext.url)) {
                this.objectURLCache.touch({ key: fromKey, thumbSize: fromThumbSize });
            }
            return cacheContext;
        }
        if (!cacheContext) {
            this.objectURLCache.delete({ key: fromKey, thumbSize: fromThumbSize });
            return;
        }
        const movedCacheContext = this.setCacheContextURL(toMedia, toThumbSize, cacheContext.url, cacheContext.downloaded, toKey);
        this.deleteCacheContext(fromMedia, fromThumbSize, fromKey);
        return movedCacheContext;
    }
    getStickerCachedThumb(docId, toneIndex) {
        const key = getStickerThumbKey(docId, toneIndex);
        const thumb = this.stickerCachedThumbs[key];
        if (thumb) {
            this.stickerObjectURLCache.touch(key);
        }
        return thumb;
    }
    saveStickerPreview(docId, blob, width, height, toneIndex) {
        const key = getStickerThumbKey(docId, toneIndex);
        const thumb = this.stickerCachedThumbs[key];
        if (thumb && thumb.w >= width && thumb.h >= height) {
            this.stickerObjectURLCache.touch(key);
            return;
        }
        const { url, previousUrl } = this.stickerObjectURLCache.create(key, blob);
        const next = { url, w: width, h: height };
        const cache = this.stickerCachedThumbs[key] = thumb ?
            reconcileObjectURLCacheValue(thumb, next) :
            next;
        this.mirrorStickerThumb(key, cache, this.forgettableURL(previousUrl));
    }
    clearColoredStickerThumbs() {
        for (const key in this.stickerCachedThumbs) {
            const [, toneIndex] = key.split('-');
            if (toneIndex && isNaN(+toneIndex)) {
                if (!this.stickerObjectURLCache.delete(key, this.stickerCachedThumbs[key].url)) {
                    this.invalidateStickerThumb(key);
                }
            }
        }
    }
}
