import AppStorage from '@lib/storage';
import { getDatabaseState } from '@config/databases/state';
import assumeType from '@helpers/assumeType';
import forEachReverse from '@helpers/array/forEachReverse';
import findAndSplice from '@helpers/array/findAndSplice';
import { AppManager } from '@appManagers/manager';
import fixEmoji, { cleanEmoji } from '@lib/richTextProcessor/fixEmoji';
import ctx from '@environment/ctx';
import { getEnvironment } from '@environment/utils';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
import getPhotoInput from '@appManagers/utils/photos/getPhotoInput';
import getStickerEffectThumb from '@appManagers/utils/stickers/getStickerEffectThumb';
import tsNow from '@helpers/tsNow';
import SearchIndex from '@lib/searchIndex';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import toArray from '@helpers/array/toArray';
import base64ToBytes from '@helpers/string/base64ToBytes';
import StickerType from '@config/stickerType';
import { STICKERS_LOCAL_IDS, STICKERS_LOCAL_IDS_SET } from '@lib/appManagers/utils/stickers/constants';
import { getStickerSetInputByDice, getStickerSetInputById, getStickerSetInputByLocalId, getStickerSetInputByShortName, getStickerSetInputByStickerSet } from '@lib/appManagers/utils/stickers/getStickerSetInput';
const CACHE_TIME = 3600e3;
const DEFAULT_STICKER_PAGE_LIMIT = 100;
const DEFAULT_SEARCH_STICKER_LIMIT = 40;
export class AppStickersManager extends AppManager {
    constructor() {
        super(...arguments);
        this.clear = (init) => {
            this.getStickerSetPromises = {};
            this.getStickersByEmoticonsPromises = {};
            this.sounds = {};
            this.names = {};
            this.indexes = {};
            this.myStickerSets = undefined;
            this.myStickerSetsPromise = undefined;
            this.stickerMutationQueue = Promise.resolve();
            this.featuredStickersPage = undefined;
            this.featuredStickersUnread = new Set;
            this.featuredEmojiStickersPage = undefined;
            this.featuredEmojiStickersUnread = new Set;
            this.featuredEmojiStickersRequest = undefined;
            this.archivedStickersPages = {};
            this.attachedStickersPages = {};
            this.maskStickers = undefined;
            this.emojiStickerSetSearchPages = {};
            this.stickerSearchPages = {};
        };
        this.processAllStickersResult = (allStickers) => {
            assumeType(allStickers);
            // forEachReverse(allStickers.sets, (stickerSet, idx, arr) => {
            //   if(stickerSet.pFlags.videos && !getEnvironment().IS_WEBM_SUPPORTED) {
            //     arr.splice(idx, 1);
            //   }
            // });
            return allStickers;
        };
        this.onPreloadStickerSetsResult = (allStickers) => {
            const sets = allStickers.sets;
            const promises = sets.map((set) => this.getStickerSet(getStickerSetInputByStickerSet(set), { useCache: true }));
            return Promise.all(promises);
        };
    }
    after() {
        this.storage = new AppStorage(getDatabaseState(this.getAccountNumber()), 'stickerSets');
        this.clear(true);
        this.rootScope.addEventListener('user_auth', () => {
            var _a;
            setTimeout(() => {
                this.getAnimatedEmojiStickerSet();
                Promise.resolve(this.getLocalStickerSet(STICKERS_LOCAL_IDS.GENERIC_ANIMATIONS)).then(async(messagesStickerSet) => {
                    for (const doc of (messagesStickerSet === null || messagesStickerSet === void 0 ? void 0 : messagesStickerSet.documents) || []) {
                        await this.apiFileManager.downloadMedia({ media: doc });
                    }
                });
                // this.getFavedStickersStickers();
            }, 1000);
            if (!this.getGreetingStickersPromise) {
                (_a = this.getGreetingStickersTimeout) !== null && _a !== void 0 ? _a : (this.getGreetingStickersTimeout = ctx.setTimeout(() => {
                    this.getGreetingStickersTimeout = undefined;
                    this.getGreetingSticker(true);
                }, 5000));
            }
            this.rootScope.addEventListener('app_config', () => this.onStickersUpdated('faved', true));
        });
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateNewStickerSet: (update) => {
                const stickerSet = update.stickerset;
                this.saveStickerSet(stickerSet, this.getCacheKey(getStickerSetInputById(stickerSet.set)));
                this.rootScope.dispatchEvent('stickers_installed', stickerSet.set);
            },
            updateRecentStickers: () => this.onStickersUpdated('recent', true),
            updateFavedStickers: () => this.onStickersUpdated('faved', true),
            updateMoveStickerSetToTop: (update) => {
                this.rootScope.dispatchEvent('stickers_top', update.stickerset);
            },
            updateStickerSetsOrder: (update) => {
                this.rootScope.dispatchEvent('stickers_order', {
                    type: update.pFlags.emojis ? 'emojis' : (update.pFlags.masks ? 'masks' : 'stickers'),
                    order: update.order
                });
            }
            // updateStickerSets: (update) => {
            //   if(update.pFlags.masks) {
            //     return;
            //   }
            //   this.storage.clear(false);
            //   if(update.pFlags.emojis) {
            //   } else {
            //     this.favedStickers = undefined;
            //     this.recentStickers = undefined;
            //     this.onStickersUpdated('recent', true);
            //     this.onStickersUpdated('faved', true);
            //   }
            // }
        });
    }
    async onStickersUpdated(type, overwrite) {
        const stickers = await (type === 'faved' ? this.getFavedStickersStickers(overwrite) : this.getRecentStickersStickers(overwrite));
        this.rootScope.dispatchEvent('stickers_updated', {
            type,
            stickers
        });
    }
    getGreetingSticker(justPreload = false) {
        if (this.getGreetingStickersTimeout) {
            clearTimeout(this.getGreetingStickersTimeout);
            this.getGreetingStickersTimeout = undefined;
        }
        if (!this.getGreetingStickersPromise) {
            this.getGreetingStickersPromise = this.getStickersByEmoticon({
                emoticon: '👋⭐️',
                includeServerStickers: true
            }).then((docs) => {
                if (!docs.length)
                    throw 'NO_STICKERS';
                this.greetingStickers = docs.slice();
                this.greetingStickers.sort((a, b) => Math.random() - Math.random());
            });
        }
        return this.getGreetingStickersPromise.then(() => {
            let doc;
            if (!justPreload) {
                doc = this.greetingStickers.shift();
                this.greetingStickers.push(doc);
            }
            this.apiFileManager.downloadMedia({ media: this.greetingStickers[0] }); // preload next sticker
            return doc;
        });
    }
    saveStickers(docs, context) {
        if (!docs || docs.saved)
            return docs;
        docs.saved = true;
        forEachReverse(docs, (doc, idx) => {
            doc = this.appDocsManager.saveDoc(doc, context);
            if (!doc)
                docs.splice(idx, 1);
            else
                docs[idx] = doc;
        });
        return docs;
    }
    canUseStickerSetCache(set, useCache) {
        var _a;
        return set && ((_a = set.documents) === null || _a === void 0 ? void 0 : _a.length) && ((Date.now() - set.refreshTime) < CACHE_TIME || useCache);
    }
    getStickerSet(set, params = {}) {
        if (typeof (set) === 'string') {
            set = this.names[set] || getStickerSetInputByShortName(set);
        }
        const cacheKey = this.getCacheKey(set);
        if (this.getStickerSetPromises[cacheKey]) {
            return this.getStickerSetPromises[cacheKey];
        }
        if (!params.overwrite) {
            const cachedSet = this.storage.getFromCache(cacheKey);
            if (this.canUseStickerSetCache(cachedSet, params.useCache)) {
                return cachedSet;
            }
        }
        const promise = this.getStickerSetPromises[cacheKey] = new Promise(async(resolve) => {
            if (!params.overwrite) {
                const cachedSet = await this.storage.get(cacheKey);
                if (this.canUseStickerSetCache(cachedSet, params.useCache)) {
                    delete cachedSet.documents.saved;
                    this.saveStickerSetLocal(cachedSet);
                    resolve(cachedSet);
                    if (this.getStickerSetPromises[cacheKey] === promise) {
                        delete this.getStickerSetPromises[cacheKey];
                    }
                    return;
                }
            }
            try {
                const stickerSet = await this.apiManager.invokeApi('messages.getStickerSet', {
                    stickerset: set,
                    hash: 0
                });
                this.saveStickerSet(stickerSet, cacheKey);
                resolve(stickerSet);
            }
            catch (err) {
                resolve(null);
            }
            if (this.getStickerSetPromises[cacheKey] === promise) {
                delete this.getStickerSetPromises[cacheKey];
            }
        });
        return promise;
    }
    getLocalStickerSet(id) {
        return this.getStickerSet(getStickerSetInputByLocalId(id));
    }
    async getMyStickerSetsPage({offsetId = 0, limit = 100} = {}) {
        const result = await this.apiManager.invokeApi('messages.getMyStickers', {
            offset_id: offsetId,
            limit
        });
        const sets = result.sets || [];
        sets.forEach((covered) => {
            if (covered.cover) {
                covered.cover = this.appDocsManager.saveDoc(covered.cover, {type: 'myStickerSetCover'});
            }
            const cacheKey = this.getCacheKey(getStickerSetInputById(covered.set));
            const cachedSet = this.storage.getFromCache(cacheKey) || {
                _: 'messages.stickerSet',
                documents: [],
                keywords: [],
                packs: [],
                set: covered.set
            };
            Object.assign(cachedSet, {
                cover: covered.cover,
                refreshTime: Date.now(),
                set: covered.set
            });
            this.storage.setToCache(cacheKey, cachedSet);
        });
        return {
            count: result.count || 0,
            sets
        };
    }
    async getMyStickerSets({limit = 100, offsetId = 0, overwrite = false} = {}) {
        if (this.myStickerSets && !overwrite) {
            return this.myStickerSets;
        }
        if (this.myStickerSetsPromise && !overwrite) {
            return this.myStickerSetsPromise;
        }
        const promise = (async() => {
            const allSets = [];
            let count = 0;
            let nextOffsetId = offsetId;
            do {
                const page = await this.getMyStickerSetsPage({offsetId: nextOffsetId, limit});
                count = page.count;
                allSets.push(...page.sets);
                const lastSet = page.sets.at(-1)?.set;
                const next = lastSet?.id;
                if (!page.sets.length || allSets.length >= count || next === undefined || String(next) === String(nextOffsetId)) {
                    break;
                }
                nextOffsetId = next;
            } while (true);
            const result = {count, sets: allSets};
            this.myStickerSets = result;
            return result;
        })();
        this.myStickerSetsPromise = promise;
        try {
            return await promise;
        }
        finally {
            if (this.myStickerSetsPromise === promise) {
                this.myStickerSetsPromise = undefined;
            }
        }
    }
    enqueueStickerMutation(operation) {
        const next = this.stickerMutationQueue.catch(() => undefined).then(operation);
        this.stickerMutationQueue = next.catch(() => undefined);
        return next;
    }
    saveAuthoringStickerSet(stickerSet) {
        if (stickerSet?._ !== 'messages.stickerSet' || !stickerSet.set) {
            return stickerSet;
        }
        this.saveStickerSet(stickerSet, this.getCacheKey(getStickerSetInputByStickerSet(stickerSet.set)));
        this.myStickerSets = undefined;
        this.rootScope.dispatchEvent('sticker_set_updated', stickerSet);
        return stickerSet;
    }
    checkShortName(shortName) {
        return this.apiManager.invokeApi('stickers.checkShortName', {short_name: shortName}).then(() => 'available').catch((error) => {
            if (error?.type === 'SHORT_NAME_OCCUPIED') {
                return 'taken';
            }
            return 'invalid';
        });
    }
    suggestShortName(title) {
        return this.apiManager.invokeApi('stickers.suggestShortName', {title}).then((result) => result.short_name);
    }
    createStickerSet({title, shortName, userId, stickers = [], masks = false, emojis = false, textColor = false, thumb, software} = {}) {
        const flags = (masks ? 1 : 0) | (thumb ? 4 : 0) | (software ? 8 : 0) | (emojis ? 32 : 0) | (textColor ? 64 : 0);
        const inputUserId = userId?.toUserId?.() || userId || this.rootScope.myId.toUserId();
        const params = {
            flags,
            user_id: this.appUsersManager.getUserInput(inputUserId),
            title,
            short_name: shortName,
            thumb: thumb ? getDocumentInput(thumb) : undefined,
            stickers,
            software
        };
        return this.enqueueStickerMutation(() => this.apiManager.invokeApi('stickers.createStickerSet', params).then((result) => this.saveAuthoringStickerSet(result)));
    }
    addStickerToSet({stickerSet, document, emoji, maskCoords, keywords} = {}) {
        const itemFlags = (maskCoords ? 1 : 0) | (keywords ? 2 : 0);
        const item = {
            flags: itemFlags,
            document: document?._ === 'inputDocument' ? document : getDocumentInput(document),
            emoji,
            mask_coords: maskCoords,
            keywords
        };
        const input = stickerSet?._?.startsWith?.('inputStickerSet') ? stickerSet : getStickerSetInputByStickerSet(stickerSet);
        return this.enqueueStickerMutation(() => this.apiManager.invokeApi('stickers.addStickerToSet', {
            stickerset: input,
            sticker: item
        }).then((result) => this.saveAuthoringStickerSet(result)));
    }
    changeStickerPosition({document, position} = {}) {
        return this.enqueueStickerMutation(() => this.apiManager.invokeApi('stickers.changeStickerPosition', {
            sticker: document?._ === 'inputDocument' ? document : getDocumentInput(document),
            position
        }).then((result) => this.saveAuthoringStickerSet(result)));
    }
    removeStickerFromSet({document} = {}) {
        return this.enqueueStickerMutation(() => this.apiManager.invokeApi('stickers.removeStickerFromSet', {
            sticker: document?._ === 'inputDocument' ? document : getDocumentInput(document)
        }).then((result) => this.saveAuthoringStickerSet(result)));
    }
    replaceSticker({document, newDocument, emoji, maskCoords, keywords} = {}) {
        const itemFlags = (maskCoords ? 1 : 0) | (keywords ? 2 : 0);
        return this.enqueueStickerMutation(() => this.apiManager.invokeApi('stickers.replaceSticker', {
            sticker: document?._ === 'inputDocument' ? document : getDocumentInput(document),
            new_sticker: {
                flags: itemFlags,
                document: newDocument?._ === 'inputDocument' ? newDocument : getDocumentInput(newDocument),
                emoji,
                mask_coords: maskCoords,
                keywords
            }
        }).then((result) => this.saveAuthoringStickerSet(result)));
    }
    changeSticker({document, emoji, maskCoords, keywords} = {}) {
        const flags = (emoji !== undefined ? 1 : 0) | (maskCoords !== undefined ? 2 : 0) | (keywords !== undefined ? 4 : 0);
        return this.enqueueStickerMutation(() => this.apiManager.invokeApi('stickers.changeSticker', {
            flags,
            sticker: document?._ === 'inputDocument' ? document : getDocumentInput(document),
            emoji,
            mask_coords: maskCoords,
            keywords
        }).then((result) => this.saveAuthoringStickerSet(result)));
    }
    renameStickerSet({stickerSet, title} = {}) {
        const input = stickerSet?._?.startsWith?.('inputStickerSet') ? stickerSet : getStickerSetInputByStickerSet(stickerSet);
        return this.enqueueStickerMutation(() => this.apiManager.invokeApi('stickers.renameStickerSet', {
            stickerset: input,
            title
        }).then((result) => this.saveAuthoringStickerSet(result)));
    }
    setStickerSetThumb({stickerSet, thumb, thumbDocumentId} = {}) {
        const input = stickerSet?._?.startsWith?.('inputStickerSet') ? stickerSet : getStickerSetInputByStickerSet(stickerSet);
        const flags = (thumb ? 1 : 0) | (thumbDocumentId ? 2 : 0);
        return this.enqueueStickerMutation(() => this.apiManager.invokeApi('stickers.setStickerSetThumb', {
            flags,
            stickerset: input,
            thumb: thumb ? getDocumentInput(thumb) : undefined,
            thumb_document_id: thumbDocumentId
        }).then((result) => this.saveAuthoringStickerSet(result)));
    }
    deleteStickerSet(stickerSet) {
        const input = stickerSet?._?.startsWith?.('inputStickerSet') ? stickerSet : getStickerSetInputByStickerSet(stickerSet);
        return this.enqueueStickerMutation(() => this.apiManager.invokeApi('stickers.deleteStickerSet', {
            stickerset: input
        }).then((result) => {
            if (result) {
                const cacheKey = this.getCacheKey(input);
                this.storage.delete(cacheKey, true);
                this.myStickerSets = undefined;
                this.rootScope.dispatchEvent('stickers_deleted', stickerSet?.set || stickerSet);
            }
            return result;
        }));
    }
    getAnimatedEmojiStickerSet() {
        return Promise.all([
            this.getLocalStickerSet(STICKERS_LOCAL_IDS.EMOJI),
            this.getLocalStickerSet(STICKERS_LOCAL_IDS.EMOJI_ANIMATIONS),
            this.getAnimatedEmojiSounds(),
            this.getLocalStickerSet(STICKERS_LOCAL_IDS.GENERIC_ANIMATIONS)
        ]).then(([emoji, animations]) => {
            return { emoji, animations };
        });
    }
    getAnimatedEmojiSounds(overwrite) {
        if (this.getAnimatedEmojiSoundsPromise && !overwrite)
            return this.getAnimatedEmojiSoundsPromise;
        const promise = this.getAnimatedEmojiSoundsPromise = Promise.all([
            this.apiManager.getAppConfig(overwrite),
            this.apiManager.getConfig()
        ]).then(([appConfig, config]) => {
            if (this.getAnimatedEmojiSoundsPromise !== promise) {
                return;
            }
            for (const emoji in appConfig.emojies_sounds) {
                const sound = appConfig.emojies_sounds[emoji];
                const bytes = base64ToBytes(sound.file_reference_base64);
                // if(TEST_FILE_REFERENCE_REFRESH) {
                //   bytes[0] = bytes[1] = bytes[2] = bytes[3] = bytes[4] = 0;
                //   sound.access_hash += '999';
                // }
                const doc = this.appDocsManager.saveDoc({
                    _: 'document',
                    pFlags: {},
                    id: sound.id,
                    access_hash: sound.access_hash,
                    attributes: [{
                            _: 'documentAttributeAudio',
                            duration: 1,
                            pFlags: {
                                voice: true
                            }
                        }],
                    date: 0,
                    dc_id: config.this_dc,
                    file_reference: bytes,
                    mime_type: 'audio/ogg'
                    // size: 101010 // test loading everytime
                }, {
                    type: 'emojiesSounds'
                });
                this.sounds[emoji] = doc;
            }
            // if(TEST_FILE_REFERENCE_REFRESH) {
            //   TEST_FILE_REFERENCE_REFRESH = false;
            // }
        });
        return promise;
    }
    async getRecentStickers(overwrite) {
        const res = await this.apiManager.invokeApiHashable({
            method: 'messages.getRecentStickers',
            processResult: (res) => {
                assumeType(res);
                this.recentStickers = res.stickers;
                this.saveStickers(res.stickers, { type: 'recentStickers' });
                return res;
            },
            overwrite
        });
        return res;
    }
    getRecentStickersStickers(overwrite) {
        if (overwrite)
            this.recentStickers = undefined;
        else if (this.recentStickers)
            return this.recentStickers;
        return this.getRecentStickers(overwrite).then(() => this.recentStickers);
    }
    async saveRecentSticker(docId, unsave, attached) {
        await this.getRecentStickersStickers();
        const doc = this.appDocsManager.getDoc(docId);
        findAndSplice(this.recentStickers, (_doc) => _doc.id === docId);
        if (!unsave) {
            this.recentStickers.unshift(doc);
            const docEmoticon = fixEmoji(doc.stickerEmojiRaw);
            for (const emoticon in this.getStickersByEmoticonsPromises) {
                const promise = this.getStickersByEmoticonsPromises[emoticon];
                promise.then((stickers) => {
                    const _doc = findAndSplice(stickers, (_doc) => _doc.id === doc.id);
                    if (_doc) {
                        stickers.unshift(_doc);
                    }
                    else if (emoticon.includes(docEmoticon)) {
                        stickers.unshift(doc);
                    }
                });
            }
        }
        this.rootScope.dispatchEvent('sticker_updated', { type: 'recent', faved: !unsave, document: doc });
        if (unsave) {
            this.onStickersUpdated('recent', false);
        }
        return this.apiManager.invokeApi('messages.saveRecentSticker', {
            id: getDocumentInput(doc),
            unsave,
            attached
        });
    }
    getAnimatedEmojiSticker(emoji, isAnimation) {
        const id = isAnimation ? STICKERS_LOCAL_IDS.EMOJI_ANIMATIONS : STICKERS_LOCAL_IDS.EMOJI;
        const cacheKey = this.getCacheKey(getStickerSetInputByLocalId(id));
        const stickerSet = this.storage.getFromCache(cacheKey);
        // const stickerSet = await this.getStickerSet({id});
        if (!(stickerSet === null || stickerSet === void 0 ? void 0 : stickerSet.documents))
            return;
        if (isAnimation) {
            if (['🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎'].includes(emoji)) {
                emoji = '❤️';
            }
        }
        emoji = cleanEmoji(emoji);
        const pack = stickerSet.packs.find((p) => p.emoticon === emoji);
        return pack ? this.appDocsManager.getDoc(pack.documents[0]) : undefined;
    }
    getAnimatedEmojiSoundDocument(emoji) {
        return this.sounds[cleanEmoji(emoji)];
    }
    preloadAnimatedEmojiSticker(emoji) {
        const preloadEmojiPromise = this.getAnimatedEmojiStickerSet().then(() => {
            return this.getAnimatedEmojiSticker(emoji);
        });
        return Promise.all([
            preloadEmojiPromise,
            this.preloadAnimatedEmojiStickerAnimation(emoji)
        ]).then(([doc, a]) => {
            return {
                doc: doc,
                animation: a === null || a === void 0 ? void 0 : a.doc,
                sound: a === null || a === void 0 ? void 0 : a.sound
            };
        });
    }
    preloadAnimatedEmojiStickerAnimation(emoji) {
        return this.getAnimatedEmojiStickerSet().then(() => {
            return this.getAnimatedEmojiSticker(emoji, true);
        }).then((doc) => {
            if (!doc) {
                return;
            }
            const sound = this.getAnimatedEmojiSoundDocument(emoji);
            return Promise.all([
                this.preloadSticker(doc.id),
                sound ? this.preloadSticker(sound.id) : undefined
            ]).then(() => {
                return { doc, sound };
            });
        });
    }
    preloadSticker(docId, isPremiumEffect) {
        var _a;
        const doc = this.appDocsManager.getDoc(docId);
        return this.apiFileManager.downloadMedia({ media: doc, thumb: isPremiumEffect ? (_a = doc.video_thumbs) === null || _a === void 0 ? void 0 : _a[0] : undefined });
    }
    getEmojisSearchIndex() {
        return this.indexes.emojis;
    }
    indexStickerSet(stickerSet) {
        var _a;
        var _b, _c;
        const isEmojis = stickerSet.set.pFlags.emojis;
        const index = (_a = (_b = this.indexes)[_c = isEmojis ? 'emojis' : 'stickers']) !== null && _a !== void 0 ? _a : (_b[_c] = new SearchIndex({ minChars: 2, fullWords: true }));
        const map = new Map();
        stickerSet.keywords.forEach((keyword) => {
            map.set(keyword.document_id, keyword.keyword.slice());
        });
        stickerSet.packs.forEach((pack) => {
            const emoticon = fixEmoji(pack.emoticon);
            pack.documents.forEach((docId) => {
                let array = map.get(docId);
                if (!array) {
                    map.set(docId, array = []);
                }
                array.push(emoticon);
            });
        });
        const shouldRemove = !stickerSet.set.installed_date;
        map.forEach((keywords, docId) => {
            index.indexObjectArray(docId, shouldRemove ? [] : keywords);
        });
    }
    getCacheKey(input) {
        return JSON.stringify(input);
    }
    saveStickerSetLocal(stickerSet) {
        const inputStickerSet = getStickerSetInputByStickerSet(stickerSet.set);
        if (stickerSet.set.short_name) {
            this.names[stickerSet.set.short_name] = inputStickerSet;
        }
        this.saveStickers(stickerSet.documents, {
            type: 'stickerSet',
            input: inputStickerSet
        });
        this.indexStickerSet(stickerSet);
    }
    saveStickerSet(res, cacheKey) {
        const newSet = {
            _: 'messages.stickerSet',
            set: res.set,
            packs: res.packs,
            documents: res.documents,
            keywords: res.keywords
        };
        let stickerSet = this.storage.getFromCache(cacheKey);
        if (stickerSet) {
            Object.assign(stickerSet, newSet);
        }
        else {
            stickerSet = this.storage.setToCache(cacheKey, newSet);
        }
        this.saveStickerSetLocal(newSet);
        // console.log('stickers wrote', this.stickerSets);
        const needSave = stickerSet.set.installed_date || STICKERS_LOCAL_IDS_SET.has(newSet.set.id);
        stickerSet.refreshTime = Date.now();
        this.storage.set({ [cacheKey]: stickerSet }, !needSave);
    }
    getStickerSetThumbDownloadOptions(stickerSet) {
        const thumb = stickerSet.thumbs.find((thumb) => thumb._ === 'photoSize');
        const dcId = stickerSet.thumb_dc_id;
        const isLottie = thumb.type === 'a';
        const isVideo = thumb.type === 'v';
        const input = {
            _: 'inputStickerSetThumb',
            stickerset: getStickerSetInputByStickerSet(stickerSet),
            thumb_version: stickerSet.thumb_version
        };
        return {
            dcId,
            location: input,
            size: thumb.size,
            mimeType: isLottie ? 'application/x-tgsticker' : (isVideo && getEnvironment().IS_WEBM_SUPPORTED ? 'video/webm' : 'image/webp')
        };
    }
    /* public getStickerSetThumbURL(stickerSet: MTStickerSet) {
      const thumb = stickerSet.thumb;
      const dcId = stickerSet.thumb_dc_id;
  
      const isAnimated = stickerSet.pFlags?.animated;
  
      const input: inputStickerSetThumb = {
        _: 'inputStickerSetThumb',
        stickerset: this.getStickerSetInput(stickerSet),
        volume_id: thumb.location.volume_id,
        local_id: thumb.location.local_id
      };
  
      const url = getFileURL('document', this.getStickerSetThumbDownloadOptions(stickerSet));
      return url;
  
      //return promise;
    } */
    saveCoveredStickerSets(sets) {
        for (const covered of sets || []) {
            const stickerSet = covered?.set || covered;
            if (!stickerSet?.id) {
                continue;
            }
            if (covered?.cover) {
                covered.cover = this.appDocsManager.saveDoc(covered.cover, {
                    type: 'stickerSetCover',
                    setId: stickerSet.id
                });
            }
            this.saveStickerSet(Object.assign({ documents: [], packs: [], keywords: [] }, covered), this.getCacheKey(getStickerSetInputById(stickerSet)));
        }
        return sets || [];
    }
    async getFeaturedStickersPage({hash = 0, overwrite = false} = {}) {
        const result = await this.apiManager.invokeApiHashable({
            method: 'messages.getFeaturedStickers',
            params: {hash},
            overwrite,
            processResult: (res) => {
                assumeType(res);
                if (res?._ === 'messages.featuredStickers') {
                    this.saveCoveredStickerSets(res.sets);
                    this.featuredStickersUnread = new Set(res.unread || []);
                }
                return res;
            }
        });
        this.featuredStickersPage = result || this.featuredStickersPage;
        return this.featuredStickersPage;
    }
    async getFeaturedStickers(options) {
        const result = await this.getFeaturedStickersPage(options);
        return result?.sets || [];
    }
    async getFeaturedEmojiStickersPage({hash = 0, overwrite = false} = {}) {
        if (!overwrite) {
            if (this.featuredEmojiStickersPage) {
                return this.featuredEmojiStickersPage;
            }
            if (this.featuredEmojiStickersRequest) {
                return this.featuredEmojiStickersRequest;
            }
        }
        const request = this.apiManager.invokeApiHashable({
            method: 'messages.getFeaturedEmojiStickers',
            params: {hash},
            overwrite,
            processResult: (res) => {
                assumeType(res);
                if (res?._ === 'messages.featuredStickers') {
                    this.saveCoveredStickerSets(res.sets);
                    this.featuredEmojiStickersUnread = new Set(res.unread || []);
                }
                return res;
            }
        });
        this.featuredEmojiStickersRequest = request;
        return request.then((result) => {
            this.featuredEmojiStickersPage = result || this.featuredEmojiStickersPage;
            return this.featuredEmojiStickersPage;
        }).finally(() => {
            if (this.featuredEmojiStickersRequest === request) {
                this.featuredEmojiStickersRequest = undefined;
            }
        });
    }
    async getFeaturedEmojiStickers(options) {
        const result = await this.getFeaturedEmojiStickersPage(options);
        return result?.sets || [];
    }
    readFeaturedStickers(ids) {
        const featuredIds = Array.isArray(ids) ? ids : [ids];
        return this.apiManager.invokeApi('messages.readFeaturedStickers', {
            id: featuredIds
        }).then((result) => {
            featuredIds.forEach((id) => this.featuredStickersUnread.delete(id));
            this.rootScope.dispatchEvent('featured_stickers_read', featuredIds);
            return result;
        });
    }
    async getOldFeaturedStickersPage({offset = 0, limit = DEFAULT_STICKER_PAGE_LIMIT, hash = 0, overwrite = false} = {}) {
        const result = await this.apiManager.invokeApiHashable({
            method: 'messages.getOldFeaturedStickers',
            params: {
                offset,
                limit,
                hash
            },
            overwrite,
            processResult: (res) => {
                assumeType(res);
                if (res?._ === 'messages.featuredStickers') {
                    this.saveCoveredStickerSets(res.sets);
                }
                return res;
            }
        });
        return result;
    }
    async getOldFeaturedStickers(options) {
        const result = await this.getOldFeaturedStickersPage(options);
        return result?.sets || [];
    }
    getInputStickeredMedia(media) {
        if (!media) {
            return;
        }
        if (media._ === 'inputStickeredMediaPhoto' || media._ === 'inputStickeredMediaDocument') {
            return media;
        }
        if (media._ === 'inputPhoto') {
            return {_: 'inputStickeredMediaPhoto', id: media};
        }
        if (media._ === 'inputDocument') {
            return {_: 'inputStickeredMediaDocument', id: media};
        }
        const photo = media._ === 'photo' ? media : media._ === 'messageMediaPhoto' ? media.photo : media.photo?._ === 'photo' ? media.photo : undefined;
        if (photo) {
            return {_: 'inputStickeredMediaPhoto', id: getPhotoInput(photo)};
        }
        const document = media._ === 'document' ? media : media._ === 'messageMediaDocument' ? media.document : media.document?._ === 'document' ? media.document : undefined;
        if (document) {
            return {_: 'inputStickeredMediaDocument', id: getDocumentInput(document)};
        }
        if (media._ === 'inputMediaPhoto') {
            return {_: 'inputStickeredMediaPhoto', id: media.id};
        }
        if (media._ === 'inputMediaDocument') {
            return {_: 'inputStickeredMediaDocument', id: media.id};
        }
    }
    async getAttachedStickers(media, {overwrite = false} = {}) {
        const input = this.getInputStickeredMedia(media);
        if (!input) {
            return [];
        }
        const cacheKey = this.getCacheKey(input);
        if (!overwrite && this.attachedStickersPages[cacheKey]) {
            return this.attachedStickersPages[cacheKey];
        }
        const request = this.apiManager.invokeApi('messages.getAttachedStickers', {
            media: input
        }).then((sets) => {
            this.saveCoveredStickerSets(sets);
            return sets;
        }).catch((error) => {
            delete this.attachedStickersPages[cacheKey];
            throw error;
        });
        this.attachedStickersPages[cacheKey] = request;
        return request;
    }
    async getArchivedStickers({masks = false, emojis = false, offsetId = 0, limit = DEFAULT_STICKER_PAGE_LIMIT, overwrite = false} = {}) {
        const flags = (masks ? 1 : 0) | (emojis ? 2 : 0);
        const cacheKey = `${flags}:${offsetId}:${limit}`;
        if (!overwrite && this.archivedStickersPages[cacheKey]) {
            return this.archivedStickersPages[cacheKey];
        }
        const request = this.apiManager.invokeApi('messages.getArchivedStickers', {
            flags,
            masks: masks || undefined,
            emojis: emojis || undefined,
            offset_id: offsetId,
            limit
        }).then((result) => {
            this.saveCoveredStickerSets(result.sets);
            const last = result.sets?.at(-1)?.set;
            const nextOffsetId = result.sets?.length && result.sets.length < result.count ? last?.id : undefined;
            return Object.assign({}, result, {
                offset_id: offsetId,
                next_offset_id: nextOffsetId,
                has_more: nextOffsetId !== undefined
            });
        }).catch((error) => {
            delete this.archivedStickersPages[cacheKey];
            throw error;
        });
        this.archivedStickersPages[cacheKey] = request;
        return request;
    }
    async getArchivedStickerSets(options) {
        const result = await this.getArchivedStickers(options);
        return result.sets;
    }
    async getAllArchivedStickers(options = {}) {
        const sets = [];
        let offsetId = options.offsetId || 0;
        let count = 0;
        do {
            const page = await this.getArchivedStickers(Object.assign({}, options, {offsetId}));
            count = page.count || 0;
            sets.push(...(page.sets || []));
            if (!page.has_more || page.next_offset_id === undefined || String(page.next_offset_id) === String(offsetId)) {
                break;
            }
            offsetId = page.next_offset_id;
        } while (sets.length < count);
        return {count, sets};
    }
    async getMaskStickers({hash = 0, overwrite = false} = {}) {
        const result = await this.apiManager.invokeApiHashable({
            method: 'messages.getMaskStickers',
            params: {hash},
            overwrite,
            processResult: this.processAllStickersResult
        });
        this.maskStickers = result || this.maskStickers;
        return this.maskStickers;
    }
    async searchEmojiStickerSetsPage({query = '', excludeFeatured = false, hash = 0, overwrite = false} = {}) {
        const result = await this.apiManager.invokeApiHashable({
            method: 'messages.searchEmojiStickerSets',
            params: {
                flags: excludeFeatured ? 1 : 0,
                exclude_featured: excludeFeatured || undefined,
                q: query,
                hash
            },
            overwrite,
            processResult: (res) => {
                assumeType(res);
                this.saveCoveredStickerSets(res.sets);
                return res;
            }
        });
        const key = `${excludeFeatured ? 1 : 0}:${query}`;
        this.emojiStickerSetSearchPages[key] = result;
        return result;
    }
    async searchEmojiStickerSets(query, options) {
        const result = await this.searchEmojiStickerSetsPage(Object.assign({}, options, {query}));
        return result?.sets || [];
    }
    getSearchLanguageCodes() {
        if (typeof navigator === 'undefined') {
            return [];
        }
        return [...new Set((navigator.languages || [navigator.language]).filter(Boolean))];
    }
    async searchStickersPage({query = '', emojis = false, emoticon = '', langCodes = this.getSearchLanguageCodes(), offset = 0, limit = DEFAULT_SEARCH_STICKER_LIMIT, hash = 0, overwrite = false} = {}) {
        const result = await this.apiManager.invokeApiHashable({
            method: 'messages.searchStickers',
            params: {
                flags: emojis ? 1 : 0,
                emojis: emojis || undefined,
                q: query,
                emoticon,
                lang_code: langCodes,
                offset,
                limit,
                hash
            },
            overwrite,
            processResult: (res) => {
                assumeType(res);
                if (res?.stickers) {
                    this.saveStickers(res.stickers, {type: 'stickerSearch', query});
                }
                return res;
            }
        });
        const key = `${emojis ? 1 : 0}:${query}:${emoticon}:${offset}:${limit}`;
        this.stickerSearchPages[key] = result;
        return result;
    }
    getPromoPremiumStickers() {
        return this.getStickersByEmoticon({
            emoticon: '⭐️⭐️',
            includeServerStickers: true
        });
    }
    getPremiumStickers() {
        return this.getStickersByEmoticon({
            emoticon: '📂⭐️',
            includeServerStickers: true
        });
    }
    getFavedStickers(overwrite) {
        return this.apiManager.invokeApiHashable({
            method: 'messages.getFavedStickers',
            processResult: (favedStickers) => {
                assumeType(favedStickers);
                this.saveStickers(favedStickers.stickers, { type: 'favedStickers' });
                this.favedStickers = favedStickers.stickers;
                return favedStickers;
            },
            overwrite
        });
    }
    getFavedStickersStickers(overwrite) {
        if (overwrite)
            this.favedStickers = undefined;
        else if (this.favedStickers)
            return this.favedStickers;
        return this.getFavedStickers(overwrite).then(() => this.favedStickers);
    }
    getFavedStickersLimit() {
        return this.apiManager.getLimit('favedStickers');
    }
    async faveSticker(docId, unfave) {
        if (!this.favedStickers) {
            await this.getFavedStickersStickers();
        }
        const limit = await this.getFavedStickersLimit();
        const doc = this.appDocsManager.getDoc(docId);
        findAndSplice(this.favedStickers, (_doc) => _doc.id === doc.id);
        let limitReached = false;
        if (!unfave) {
            this.favedStickers.unshift(doc);
            const spliced = this.favedStickers.splice(limit, this.favedStickers.length - limit);
            limitReached = spliced.length > 0;
        }
        this.rootScope.dispatchEvent('sticker_updated', { type: 'faved', faved: !unfave, document: doc, limitReached });
        return this.apiManager.invokeApi('messages.faveSticker', {
            id: getDocumentInput(doc),
            unfave
        }).then(() => {
            if (unfave) {
                this.onStickersUpdated('faved', true);
            }
        });
    }
    async toggleStickerSet(set) {
        const input = getStickerSetInputByStickerSet(set);
        const cacheKey = this.getCacheKey(input);
        const stickerSet = this.storage.getFromCache(cacheKey);
        set = stickerSet.set;
        if (set.installed_date) {
            const res = await this.apiManager.invokeApi('messages.uninstallStickerSet', {
                stickerset: input
            });
            if (res) {
                delete set.installed_date;
                this.saveStickerSetLocal(stickerSet);
                this.rootScope.dispatchEvent('stickers_deleted', set);
                this.storage.delete(cacheKey, true);
                return true;
            }
        }
        else {
            const res = await this.apiManager.invokeApi('messages.installStickerSet', {
                stickerset: input,
                archived: false
            });
            if (res) {
                set.installed_date = tsNow(true);
                this.saveStickerSetLocal(stickerSet);
                this.rootScope.dispatchEvent('stickers_installed', set);
                return true;
            }
        }
        return false;
    }
    toggleStickerSets(sets, options = {}) {
        const hasServerAction = options.uninstall !== undefined || options.archive !== undefined || options.unarchive !== undefined;
        if (!hasServerAction) {
            return Promise.all(sets.map((set) => this.toggleStickerSet(set)));
        }
        const {uninstall = false, archive = false, unarchive = false} = options;
        const flags = (uninstall ? 1 : 0) | (archive ? 2 : 0) | (unarchive ? 4 : 0);
        return this.apiManager.invokeApiSingle('messages.toggleStickerSets', {
            flags,
            uninstall: uninstall || undefined,
            archive: archive || undefined,
            unarchive: unarchive || undefined,
            stickersets: sets.map((set) => getStickerSetInputByStickerSet(set.set || set))
        });
    }
    async searchStickerSets(query, excludeFeatured = true) {
        const flags = excludeFeatured ? 1 : 0;
        const res = await this.apiManager.invokeApiHashable({
            method: 'messages.searchStickerSets',
            params: {
                flags,
                exclude_featured: excludeFeatured || undefined,
                q: query
            },
            processResult: (res) => {
                assumeType(res);
                // forEachReverse(res.sets, (covered, idx, arr) => {
                //   if(covered.set.pFlags.videos && !getEnvironment().IS_WEBM_SUPPORTED) {
                //     arr.splice(idx, 1);
                //   }
                // });
                res.sets.forEach((covered) => {
                    this.saveStickerSet(Object.assign({ set: covered.set, documents: [], keywords: [], packs: [] }, covered), this.getCacheKey(getStickerSetInputById(covered.set)));
                });
                return res;
            }
        });
        const foundSaved = [];
        const cache = this.storage.getCache();
        for (const id in cache) {
            const { set } = cache[id];
            if (set.title.toLowerCase().includes(query.toLowerCase()) && !res.sets.find((c) => c.set.id === set.id)) {
                foundSaved.push({ _: 'stickerSetCovered', set, cover: null });
            }
        }
        return res.sets.concat(foundSaved);
    }
    getAllStickers() {
        return this.apiManager.invokeApiHashable({
            method: 'messages.getAllStickers',
            processResult: this.processAllStickersResult
        });
    }
    getEmojiStickers() {
        return this.apiManager.invokeApiHashable({
            method: 'messages.getEmojiStickers',
            processResult: this.processAllStickersResult
        });
    }
    preloadStickerSets() {
        return this.getAllStickers().then(this.onPreloadStickerSetsResult);
    }
    preloadEmojiSets() {
        return this.getEmojiStickers().then(this.onPreloadStickerSetsResult);
    }
    // TODO: detect "🤷" by "🤷‍♂️"
    getStickersByEmoticon({ emoticon, includeOurStickers, includeServerStickers, excludePremiumEffectStickers, overwrite }) {
        const emoticonArray = toArray(emoticon).map((emoji) => fixEmoji(emoji));
        emoticon = emoticonArray.join('');
        const cacheKey = emoticon + (includeOurStickers ? '1' : '0') + (includeServerStickers ? '1' : '0');
        if (this.getStickersByEmoticonsPromises[cacheKey] && !overwrite) {
            return this.getStickersByEmoticonsPromises[cacheKey];
        }
        return this.getStickersByEmoticonsPromises[cacheKey] = Promise.all([
            includeServerStickers ? this.apiManager.invokeApiHashable({
                method: 'messages.getStickers',
                params: {
                    emoticon
                },
                processResult: (stickers) => stickers
            }) : undefined,
            includeOurStickers ? this.preloadStickerSets() : [],
            includeOurStickers ? this.getRecentStickers() : undefined
        ]).then(([messagesStickers, installedSets, recentStickers]) => {
            const foundStickers = messagesStickers ?
                this.saveStickers(messagesStickers.stickers, { type: 'stickerSearch', emoticon }) :
                [];
            const cachedStickersAnimated = [], cachedStickersStatic = [];
            // console.log('getStickersByEmoticon', messagesStickers, installedSets, recentStickers);
            const iteratePacks = (packs) => {
                for (const emoticon of emoticonArray) {
                    for (const pack of packs) {
                        const packEmoticon = fixEmoji(pack.emoticon);
                        if (packEmoticon.includes(emoticon)) {
                            for (const docId of pack.documents) {
                                const doc = this.appDocsManager.getDoc(docId);
                                (doc.animated ? cachedStickersAnimated : cachedStickersStatic).push(doc);
                            }
                        }
                    }
                }
            };
            if (recentStickers) {
                iteratePacks(recentStickers.packs);
                const stickers = recentStickers.stickers;
                [cachedStickersAnimated, cachedStickersStatic].forEach((s) => {
                    s.sort((a, b) => stickers.indexOf(a) - stickers.indexOf(b));
                });
            }
            for (const set of installedSets) {
                iteratePacks(set.packs);
            }
            /* const entities = parseEntities(emoticon);
            if(entities.length === 1) {
              [cachedStickersAnimated, cachedStickersStatic].forEach((s) => {
                forEachReverse(s, (doc, idx) => {
                  const docEmoticon = fixEmoji(doc.stickerEmojiRaw);
                  if(docEmoticon !== emoticon) {
                    s.splice(idx, 1);
                  }
                });
              });
            } */
            const stickers = [...new Set(cachedStickersAnimated.concat(cachedStickersStatic, foundStickers))] /* .filter((doc) => !doc.animated) */;
            forEachReverse(stickers, (sticker, idx, arr) => {
                if ((sticker.sticker === StickerType.WebM && !getEnvironment().IS_WEBM_SUPPORTED) ||
                    (excludePremiumEffectStickers && !this.rootScope.premium && getStickerEffectThumb(sticker))) {
                    arr.splice(idx, 1);
                }
            });
            return stickers;
        });
    }
    async splitSearchQuery(query) {
        query = query.trim();
        if (!query) {
            return [];
        }
        const entities = parseEntities(query);
        const emojiEntities = entities
            .filter((entity) => entity._ === 'messageEntityEmoji' || entity._ === 'messageEntityCustomEmoji')
            .map((entity) => query.slice(entity.offset, entity.offset + entity.length));
        let emojis = emojiEntities;
        if (!emojis.length) {
            emojis = (await this.appEmojiManager.prepareAndSearchEmojis({ q: query, limit: 200, minChars: 1 })).map(({ emoji }) => emoji);
        }
        return emojis;
    }
    async searchStickers(query) {
        return this.getStickersByEmoticon({
            emoticon: await this.splitSearchQuery(query),
            includeOurStickers: true
        });
    }
    clearRecentStickers() {
        if (this.recentStickers) {
            this.recentStickers.length = 0;
            this.onStickersUpdated('recent', false);
        }
        return this.apiManager.invokeApi('messages.clearRecentStickers');
    }
    clearRecentReactions() {
        return this.apiManager.invokeApi('messages.clearRecentReactions');
    }
    reorderStickerSets(order, emojis, masks) {
        return this.apiManager.invokeApi('messages.reorderStickerSets', {
            emojis,
            masks,
            order
        }).then(() => {
            this.apiUpdatesManager.processLocalUpdate({
                _: 'updateStickerSetsOrder',
                order,
                pFlags: {
                    emojis: emojis || undefined,
                    masks: masks || undefined
                }
            });
        });
    }
    getStickerSetByDice(emoticon) {
        return this.getStickerSet(getStickerSetInputByDice(emoticon));
    }
}
