var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { DEFAULT_BACKGROUND_SLUG } from '@config/app';
import blur from '@helpers/blur';
import CacheStorageController from '@lib/files/cacheStorage';
import StaticUtilityClass from '@lib/staticUtilityClass';
import { getCurrentAccount } from '@lib/accounts/getCurrentAccount';
import { addSharedObjectURLUpdateListener, createSharedObjectURL, pinObjectURL, releaseSharedObjectURL, setSharedObjectURL } from '@helpers/objectUrl';
import { makeObjectUrlOwner, parseObjectUrlOwner } from '@helpers/objectUrlUtils';
class ChatBackgroundStore extends StaticUtilityClass {
    static ensureObjectURLUpdates() {
        if (this.isListeningForObjectURLUpdates) {
            return;
        }
        this.isListeningForObjectURLUpdates = true;
        addSharedObjectURLUpdateListener(({ owner, url, previousUrl }) => {
            const details = parseObjectUrlOwner(owner);
            if ((details === null || details === void 0 ? void 0 : details.namespace) !== 'background') {
                return;
            }
            if (url === undefined) {
                if (this.backgroundPromises[owner] === previousUrl) {
                    delete this.backgroundPromises[owner];
                }
            }
            else {
                this.backgroundPromises[owner] = url;
            }
        });
    }
    static getWallPaperStorageUrl(slug, blur) {
        return `backgrounds/${slug}${blur ? '?blur' : ''}`;
    }
    static hasWallPaperStorageUrl(slug, blur) {
        const storageUrl = this.getWallPaperStorageUrl(slug, blur);
        return this.cacheStorage.has(storageUrl);
    }
    static getBackgroundObjectUrlOwner(storageUrl) {
        return makeObjectUrlOwner('background', getCurrentAccount(), storageUrl);
    }
    static getBackground({ slug, canDownload, blur, managers, appDownloadManager }) {
        this.ensureObjectURLUpdates();
        const storageUrl = this.getWallPaperStorageUrl(slug, blur);
        const owner = this.getBackgroundObjectUrlOwner(storageUrl);
        const existing = this.backgroundPromises[owner];
        if (existing) {
            return existing;
        }
        const canReallyDownload = canDownload && !!managers && !!appDownloadManager;
        const promise = this.cacheStorage.getFile(storageUrl).then((blob) => __awaiter(this, void 0, void 0, function* () {
            const url = yield createSharedObjectURL(blob, owner);
            const current = this.backgroundPromises[owner];
            // * superseded by a concurrent setBackgroundUrlToCache — keep that value;
            // * a plain delete mid-flight keeps our fresh URL valid
            if (current !== promise && current !== undefined) {
                if (current !== url) {
                    releaseSharedObjectURL(owner, url);
                }
                return current;
            }
            return this.backgroundPromises[owner] = url;
        }), canReallyDownload ? (err) => __awaiter(this, void 0, void 0, function* () {
            if (err.type !== 'NO_ENTRY_FOUND') {
                throw err;
            }
            const wallPaper = yield managers.appThemesManager.getWallPaperBySlug(slug);
            let url = yield appDownloadManager.downloadMediaURL({
                media: wallPaper.document
            });
            if (blur) {
                url = yield this.blurWallPaperImage(url);
            }
            this.saveWallPaperToCache(slug, url, blur);
            const current = this.backgroundPromises[owner];
            if (current !== promise && current !== undefined) {
                return current;
            }
            setSharedObjectURL(owner, url);
            return this.backgroundPromises[owner] = url;
        }) : undefined);
        // * a transient failure must not stay cached — let the next call retry
        promise.catch(() => {
            if (this.backgroundPromises[owner] === promise) {
                delete this.backgroundPromises[owner];
            }
        });
        this.backgroundPromises[owner] = promise;
        return promise;
    }
    static blurWallPaperImage(url) {
        const { canvas, promise } = blur(url, 12, 4);
        return promise.then(() => {
            return canvas.toDataURL();
        });
    }
    static saveWallPaperToCache(slug, url, blur) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!slug || slug === DEFAULT_BACKGROUND_SLUG) {
                return;
            }
            const release = pinObjectURL(url);
            try {
                const response = yield fetch(url);
                const clonedResponse = response.clone();
                const blob = yield response.blob();
                const result = yield this.cacheStorage.save({
                    entryName: this.getWallPaperStorageUrl(slug, blur),
                    response: clonedResponse,
                    size: blob.size
                });
                return result;
            }
            finally {
                release();
            }
        });
    }
    static setBackgroundUrlToCache({ slug, url, blur }) {
        this.ensureObjectURLUpdates();
        const storageUrl = this.getWallPaperStorageUrl(slug, blur);
        const owner = this.getBackgroundObjectUrlOwner(storageUrl);
        setSharedObjectURL(owner, url);
        this.backgroundPromises[owner] = url;
    }
    static deleteBackgroundUrlFromCache({ slug, blur }) {
        const storageUrl = this.getWallPaperStorageUrl(slug, blur);
        const owner = this.getBackgroundObjectUrlOwner(storageUrl);
        const url = this.backgroundPromises[owner];
        delete this.backgroundPromises[owner];
        if (typeof (url) === 'string') {
            releaseSharedObjectURL(owner, url);
        }
    }
    /**
     * Warm the Chat Wallpaper picker ahead of time without materializing object URLs for every
     * wallpaper. `downloadMediaVoid` fills the persistent media cache while keeping the full Blob
     * out of this tab's resolved-download cache; a shared URL is created only when a tile is used.
     */
    static preloadWallPapers(managers, appDownloadManager) {
        return __awaiter(this, void 0, void 0, function* () {
            let wallPapers;
            try {
                wallPapers = yield managers.appThemesManager.getWallPapers();
            }
            catch (err) {
                return; // best-effort prefetch — give up silently if the list can't be fetched
            }
            // Keep the synchronous list cache warm so the picker can render its grid without an async wait.
            this.cachedWallPapers = wallPapers;
            for (const wallPaper of wallPapers) {
                const { slug, document } = wallPaper;
                // Color-only wallpapers have no slug; the default pattern is bundled — neither downloads.
                if (!slug || slug === DEFAULT_BACKGROUND_SLUG || !document) {
                    continue;
                }
                // fire-and-forget: warm all wallpapers in parallel
                Promise.resolve(appDownloadManager.downloadMediaVoid({ media: document })).catch(() => { });
            }
        });
    }
}
ChatBackgroundStore.cacheStorage = new CacheStorageController('cachedBackgrounds');
ChatBackgroundStore.backgroundPromises = {};
ChatBackgroundStore.isListeningForObjectURLUpdates = false;
export default ChatBackgroundStore;
