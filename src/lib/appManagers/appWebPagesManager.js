/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import { AppManager } from '@appManagers/manager';
import findAndSplice from '@helpers/array/findAndSplice';
const photoTypeSet = new Set(['photo', 'video', 'gif', 'document']);
const WEB_PAGE_PREVIEW_CACHE_LIMIT = 100;
const WEB_PAGE_PREVIEW_CACHE_TTL = 5 * 60 * 1000;
const WEB_PAGE_PREVIEW_ERROR_CACHE_TTL = 5 * 1000;
export class AppWebPagesManager extends AppManager {
    constructor() {
        super(...arguments);
        this.webpages = {};
        this.pendingWebPages = {};
        this.webPagePreviewCache = new Map();
        this.clear = () => {
            this.webpages = {};
            this.pendingWebPages = {};
            this.webPagePreviewCache.clear();
        };
    }
    after() {
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateWebPage: (update) => {
                this.saveWebPage(update.webpage);
            },
            updateChannelWebPage: (update) => {
                this.saveWebPage(update.webpage);
            }
        });
    }
    dispatchWebPageUpdated(id, pendingSet) {
        const msgs = [];
        pendingSet === null || pendingSet === void 0 ? void 0 : pendingSet.forEach((value) => {
            const [peerId, mid, scheduledMarker] = value.split('_');
            msgs.push({
                peerId: +peerId,
                mid: +mid,
                isScheduled: scheduledMarker === 's'
            });
        });
        this.rootScope.dispatchEvent('webpage_updated', { id, msgs });
    }
    saveWebPage(apiWebPage, messageKey, mediaContext) {
        var _a, _b, _c, _d, _e, _f, _g, _h;
        if (!apiWebPage || apiWebPage._ === 'webPageNotModified') {
            return;
        }
        const { id } = apiWebPage;
        const oldWebPage = this.webpages[id];
        if (apiWebPage._ === 'webPageEmpty') {
            if ((oldWebPage === null || oldWebPage === void 0 ? void 0 : oldWebPage._) !== 'webPagePending')
                return;
            if (!apiWebPage.url && oldWebPage.url) {
                apiWebPage = Object.assign(Object.assign({}, apiWebPage), { url: oldWebPage.url });
            }
            safeReplaceObject(oldWebPage, apiWebPage);
            this.dispatchWebPageUpdated(id, this.pendingWebPages[id]);
            return oldWebPage;
        }
        if ((oldWebPage === null || oldWebPage === void 0 ? void 0 : oldWebPage._) === 'webPage' && apiWebPage._ !== oldWebPage._) {
            this.log.warn('ignore webpage update, type changed', oldWebPage, apiWebPage);
            return oldWebPage;
        }
        const isUpdated = oldWebPage &&
            (oldWebPage._ !== apiWebPage._ ||
                oldWebPage.hash !== apiWebPage.hash);
        let isMediaUpdated = false;
        mediaContext !== null && mediaContext !== void 0 ? mediaContext : (mediaContext = {
            type: 'webPage',
            url: apiWebPage.url
        });
        if (apiWebPage._ === 'webPage') {
            if (((_a = apiWebPage.photo) === null || _a === void 0 ? void 0 : _a._) === 'photo') {
                apiWebPage.photo = this.appPhotosManager.savePhoto(apiWebPage.photo, mediaContext);
            }
            else {
                delete apiWebPage.photo;
            }
            if (((_b = apiWebPage.document) === null || _b === void 0 ? void 0 : _b._) === 'document') {
                apiWebPage.document = this.appDocsManager.saveDoc(apiWebPage.document, mediaContext);
            }
            else {
                if (apiWebPage.type === 'document') {
                    delete apiWebPage.type;
                }
                delete apiWebPage.document;
            }
            if ((oldWebPage === null || oldWebPage === void 0 ? void 0 : oldWebPage._) === apiWebPage._) {
                isMediaUpdated = ((_c = oldWebPage.photo) === null || _c === void 0 ? void 0 : _c.id) !== ((_d = apiWebPage.photo) === null || _d === void 0 ? void 0 : _d.id) ||
                    ((_e = oldWebPage.document) === null || _e === void 0 ? void 0 : _e.id) !== ((_f = apiWebPage.document) === null || _f === void 0 ? void 0 : _f.id);
            }
            const siteName = apiWebPage.site_name;
            const shortTitle = apiWebPage.title || apiWebPage.author || '';
            if (siteName && shortTitle === siteName) {
                delete apiWebPage.site_name;
            }
            for (const attribute of apiWebPage.attributes || []) {
                switch (attribute._) {
                    case 'webPageAttributeStory': {
                        const cache = this.appStoriesManager.getPeerStoriesCache(this.appPeersManager.getPeerId(attribute.peer));
                        attribute.story = this.appStoriesManager.saveStoryItem(attribute.story, cache);
                        break;
                    }
                    case 'webPageAttributeStickerSet': {
                        attribute.stickers = attribute.stickers.map((doc) => this.appDocsManager.saveDoc(doc, mediaContext)).filter(Boolean);
                        break;
                    }
                    case 'webPageAttributeUniqueStarGift':
                        this.appGiftsManager.saveGiftDocuments(attribute.gift, mediaContext);
                        break;
                    case 'webPageAttributeStarGiftCollection': {
                        attribute.icons = attribute.icons.map((doc) => this.appDocsManager.saveDoc(doc, mediaContext)).filter(Boolean);
                        break;
                    }
                }
            }
            const cachedPage = apiWebPage.cached_page;
            if (cachedPage) {
                cachedPage.photos = (_g = cachedPage.photos) === null || _g === void 0 ? void 0 : _g.map((photo) => {
                    return this.appPhotosManager.savePhoto(photo, mediaContext);
                }).filter(Boolean);
                cachedPage.documents = (_h = cachedPage.documents) === null || _h === void 0 ? void 0 : _h.map((doc) => {
                    return this.appDocsManager.saveDoc(doc, mediaContext);
                }).filter(Boolean);
                if (apiWebPage.photo) {
                    findAndSplice(cachedPage.photos, (photo) => photo.id === apiWebPage.photo.id);
                    cachedPage.photos.push(apiWebPage.photo);
                }
                if (apiWebPage.document) {
                    findAndSplice(cachedPage.documents, (doc) => doc.id === apiWebPage.document.id);
                    cachedPage.documents.push(apiWebPage.document);
                }
                cachedPage.blocks.forEach((block) => {
                    if ('channel' in block) {
                        this.appChatsManager.saveApiChats([block.channel]);
                    }
                });
            }
            if (!photoTypeSet.has(apiWebPage.type) &&
                !apiWebPage.description &&
                apiWebPage.photo) {
                apiWebPage.type = 'photo';
            }
        }
        let pendingSet = this.pendingWebPages[id];
        if (messageKey) {
            if (!pendingSet)
                pendingSet = this.pendingWebPages[id] = new Set();
            pendingSet.add(messageKey);
        }
        if (oldWebPage === undefined) {
            this.webpages[id] = apiWebPage;
        }
        else {
            safeReplaceObject(oldWebPage, apiWebPage);
        }
        if ((!messageKey && isUpdated) || isMediaUpdated) {
            this.dispatchWebPageUpdated(id, pendingSet);
        }
        return apiWebPage;
    }
    getMessageKeyForPendingWebPage(peerId, mid, isScheduled) {
        return peerId + '_' + mid + (isScheduled ? '_s' : '');
    }
    deleteWebPageFromPending(webPage, messageKey) {
        const id = webPage.id;
        if (!id) {
            return;
        }
        const set = this.pendingWebPages[id];
        if (set && set.has(messageKey)) {
            set.delete(messageKey);
            if (!set.size) {
                delete this.pendingWebPages[id];
            }
        }
    }
    getCachedWebPage(id) {
        return this.webpages[id];
    }
    getWebPagePreview(url) {
        const cached = this.webPagePreviewCache.get(url);
        if (cached) {
            if (cached.expiresAt > Date.now()) {
                this.webPagePreviewCache.delete(url);
                this.webPagePreviewCache.set(url, cached);
                return cached.promise;
            }
            this.webPagePreviewCache.delete(url);
        }
        const promise = this.apiManager.invokeApiSingle('messages.getWebPagePreview', {
            message: url
        }).then((preview) => {
            this.appPeersManager.saveApiPeers(preview);
            if (preview.media._ !== 'messageMediaWebPage')
                return;
            if (preview.media.webpage._ !== 'webPageNotModified' && !preview.media.webpage.url) {
                preview.media.webpage.url = url;
            }
            const webpage = this.saveWebPage(preview.media.webpage);
            if (webpage)
                preview.media.webpage = this.getCachedWebPage(webpage.id) || webpage;
            return preview.media;
        });
        const entry = {
            expiresAt: Date.now() + WEB_PAGE_PREVIEW_CACHE_TTL,
            promise
        };
        promise.then(() => {
            entry.expiresAt = Date.now() + WEB_PAGE_PREVIEW_CACHE_TTL;
        }, () => {
            entry.expiresAt = Date.now() + WEB_PAGE_PREVIEW_ERROR_CACHE_TTL;
        });
        this.webPagePreviewCache.set(url, entry);
        if (this.webPagePreviewCache.size > WEB_PAGE_PREVIEW_CACHE_LIMIT) {
            this.webPagePreviewCache.delete(this.webPagePreviewCache.keys().next().value);
        }
        return promise;
    }
    getWebPage(url) {
        return this.apiManager.invokeApiHashable({
            method: 'messages.getWebPage',
            processResult: (messagesWebPage) => {
                this.appPeersManager.saveApiPeers(messagesWebPage);
                return this.saveWebPage(messagesWebPage.webpage);
            },
            params: {
                url
            }
        });
    }
}
