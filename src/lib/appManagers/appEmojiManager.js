import App from '@config/app';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import isObject from '@helpers/object/isObject';
import validateInitObject from '@helpers/object/validateInitObject';
import fixEmoji from '@lib/richTextProcessor/fixEmoji';
import SearchIndex from '@lib/searchIndex';
import { AppManager } from '@appManagers/manager';
import deferredPromise from '@helpers/cancellablePromise';
import pause from '@helpers/schedulers/pause';
import filterUnique from '@helpers/array/filterUnique';
import assumeType from '@helpers/assumeType';
import flatten from '@helpers/array/flatten';
import { getEmojiSkinToneBase, getEmojiSkinToneVariants } from '@helpers/emojiSkinTone';
const EMOJI_LANG_PACK = {
    keywords: {},
    version: 0,
    langCode: App.langPackCode
};
const RECENT_MAX_LENGTH = 32;
export class AppEmojiManager extends AppManager {
    constructor() {
        super(...arguments);
        this.keywordLangPacks = {};
        this.indexedLangPacks = {};
        this.getKeywordsPromises = {};
        this.recent = {};
        this.getRecentEmojisPromises = {};
        this.getCustomEmojiDocumentPromises = new Map();
        this.emojiGroups = {};
    }
    /* public getPopularEmoji() {
      return stateStorage.get('emojis_popular').then((popEmojis) => {
        var result = []
        if (popEmojis && popEmojis.length) {
          for (var i = 0, len = popEmojis.length; i < len; i++) {
            result.push({code: popEmojis[i][0], rate: popEmojis[i][1]})
          }
          callback(result)
          return
        }
  
        return stateStorage.get('emojis_recent').then((recentEmojis) => {
          recentEmojis = recentEmojis || popular || []
          var shortcut
          var code
          for (var i = 0, len = recentEmojis.length; i < len; i++) {
            shortcut = recentEmojis[i]
            if (Array.isArray(shortcut)) {
              shortcut = shortcut[0]
            }
            if (shortcut && typeof shortcut === 'string') {
              if (shortcut.charAt(0) == ':') {
                shortcut = shortcut.substr(1, shortcut.length - 2)
              }
              if (code = shortcuts[shortcut]) {
                result.push({code: code, rate: 1})
              }
            }
          }
          callback(result)
        });
      });
    }
  
    function pushPopularEmoji (code) {
      getPopularEmoji(function (popularEmoji) {
        var exists = false
        var count = popularEmoji.length
        var result = []
        for (var i = 0; i < count; i++) {
          if (popularEmoji[i].code == code) {
            exists = true
            popularEmoji[i].rate++
          }
          result.push([popularEmoji[i].code, popularEmoji[i].rate])
        }
        if (exists) {
          result.sort(function (a, b) {
            return b[1] - a[1]
          })
        } else {
          if (result.length > 41) {
            result = result.slice(0, 41)
          }
          result.push([code, 1])
        }
        ConfigStorage.set({emojis_popular: result})
      })
    } */
    getEmojiKeywords(langCode = App.langPackCode) {
        const promise = this.getKeywordsPromises[langCode];
        if (promise) {
            return promise;
        }
        const storageKey = 'emojiKeywords_' + langCode;
        return this.getKeywordsPromises[langCode] = this.appStateManager.storage.get(storageKey).then((pack) => {
            if (!isObject(pack)) {
                pack = {};
            }
            validateInitObject(EMOJI_LANG_PACK, pack);
            // important
            pack.langCode = langCode;
            this.keywordLangPacks[langCode] = pack;
            const method = pack.version ? 'messages.getEmojiKeywordsDifference' : 'messages.getEmojiKeywords';
            const params = pack.version ? {
                lang_code: pack.langCode,
                from_version: pack.version
            } : {
                lang_code: pack.langCode
            };
            return this.apiManager.invokeApiSingle(method, params).then((keywordsDifference) => {
                pack.version = keywordsDifference.version;
                const packKeywords = pack.keywords;
                const keywords = keywordsDifference.keywords;
                for (let i = 0, length = keywords.length; i < length; ++i) {
                    const { keyword, emoticons } = keywords[i];
                    packKeywords[keyword] = emoticons;
                }
                this.appStateManager.storage.set({
                    [storageKey]: pack
                });
                return pack;
            }, () => {
                return pack;
            });
        });
    }
    getBothEmojiKeywords() {
        const promises = [
            this.getEmojiKeywords()
        ];
        if (this.networkerFactory.language !== App.langPackCode) {
            promises.push(this.getEmojiKeywords(this.networkerFactory.language));
        }
        if (!this.recent.native) {
            promises.push(this.getRecentEmojis('native'));
        }
        if (this.rootScope.premium) {
            promises.push(this.appStickersManager.preloadEmojiSets());
        }
        return Promise.all(promises);
    }
    indexEmojis() {
        if (!this.index) {
            this.index = new SearchIndex({ minChars: 2, fullWords: true });
        }
        for (const langCode in this.keywordLangPacks) {
            if (this.indexedLangPacks[langCode]) {
                continue;
            }
            const pack = this.keywordLangPacks[langCode];
            const keywords = pack.keywords;
            for (const keyword in keywords) {
                const emoticons = keywords[keyword];
                this.index.indexObject(emoticons, keyword);
            }
            this.indexedLangPacks[langCode] = true;
        }
    }
    searchEmojis({ q, limit = 40, minChars = 2, addCustom }) {
        this.indexEmojis();
        q = q.toLowerCase().replace(/_/g, ' ');
        // const perf = performance.now();
        let emojis /* , docIds: Array<DocId> */;
        if (q.trim()) {
            const set = this.index.search(q, minChars);
            emojis = filterUnique(flatten(Array.from(set)));
            emojis.length = Math.min(40, emojis.length);
        }
        else {
            emojis = this.recent.native.concat(AppEmojiManager.POPULAR_EMOJI).slice(0, RECENT_MAX_LENGTH);
            emojis = filterUnique(emojis);
        }
        const appEmojis = [];
        const foundCustomEmoji = new Set();
        const customEmojiIndex = addCustom && this.appStickersManager.getEmojisSearchIndex();
        emojis.forEach((emoji) => {
            if ( /* this.rootScope.premium &&  */customEmojiIndex) {
                const customEmojisResult = customEmojiIndex.search(emoji, minChars);
                const customEmojis = Array.from(customEmojisResult)
                    .filter((docId) => !foundCustomEmoji.has(docId))
                    .map((docId) => {
                    foundCustomEmoji.add(docId);
                    return { docId, emoji };
                });
                appEmojis.push(...customEmojis);
            }
            appEmojis.push({ emoji });
        });
        appEmojis.length = Math.min(limit, appEmojis.length);
        // docIds = emojis.reduce((acc, emoji) => {
        //   acc.push(...customEmojiIndex.search(emoji));
        //   return acc;
        // }, []);
        // docIds = filterUnique(docIds);
        // docIds.length = Math.min(40, docIds.length);
        // appEmojis.push(
        //   ...(docIds || []).map((docId) => ({docId, emoji: ''})),
        //   ...emojis.map((emoji) => ({emoji}))
        // );
        // console.log('searchEmojis', q, 'time', performance.now() - perf);
        /* for(let i = 0, length = emojis.length; i < length; ++i) {
          if(emojis[i].includes(zeroWidthJoiner) && !emojis[i].includes('\ufe0f')) {
            emojis[i] += '\ufe0f';
          }
        } */
        return appEmojis;
    }
    async prepareAndSearchEmojis(options) {
        await Promise.all([
            this.getBothEmojiKeywords(),
            this.appStickersManager.preloadEmojiSets()
        ]);
        return this.searchEmojis(options);
    }
    getEmojiVariants() {
        var _a;
        return (_a = this.getEmojiVariantsPromise) !== null && _a !== void 0 ? _a : (this.getEmojiVariantsPromise = this.appStateManager.getState().then((state) => {
            return this.emojiVariants = state.emojiVariants || {};
        }));
    }
    async saveEmojiVariant(emoji, tone) {
        const toneVariants = getEmojiSkinToneVariants(emoji);
        if (!toneVariants || !Number.isInteger(tone) || tone < 0 || tone > 5) {
            return;
        }
        const { baseEmoji, variants } = toneVariants;
        const emojiVariants = await this.getEmojiVariants();
        emojiVariants[baseEmoji] = tone;
        this.appStateManager.pushToState('emojiVariants', emojiVariants);
        this.rootScope.dispatchEvent('emoji_variant', {
            baseEmoji,
            emoji: variants[tone],
            tone
        });
    }
    getRecentEmojis(type) {
        var _a;
        const promises = this.getRecentEmojisPromises;
        return (_a = promises[type]) !== null && _a !== void 0 ? _a : (promises[type] = this.appStateManager.getState().then((state) => {
            let recent = [];
            if (type === 'native') {
                const { recentEmoji } = state;
                recent = Array.isArray(recentEmoji) && recentEmoji.length ? recentEmoji : AppEmojiManager.POPULAR_EMOJI;
                const normalized = filterUnique(recent.map((emoji) => getEmojiSkinToneBase(emoji)));
                if (normalized.length !== recent.length || normalized.some((emoji, index) => emoji !== recent[index])) {
                    this.appStateManager.pushToState('recentEmoji', normalized);
                }
                recent = normalized;
            }
            else {
                const { recentCustomEmoji } = state;
                recent = Array.isArray(recentCustomEmoji) && recentCustomEmoji.length ? recentCustomEmoji : [];
            }
            return this.recent[type] = recent;
        }));
    }
    modifyRecentEmoji(emoji, add) {
        const type = emoji.docId ? 'custom' : 'native';
        emoji.emoji = fixEmoji(emoji.emoji);
        if (type === 'native') {
            emoji.emoji = getEmojiSkinToneBase(emoji.emoji);
        }
        // @ts-ignore
        this.getRecentEmojis(type).then((recent) => {
            const i = emoji.docId || emoji.emoji;
            indexOfAndSplice(recent, i);
            if (add)
                recent.unshift(i);
            recent.splice(RECENT_MAX_LENGTH, recent.length - RECENT_MAX_LENGTH);
            this.appStateManager.pushToState(type === 'custom' ? 'recentCustomEmoji' : 'recentEmoji', recent);
            this.rootScope.dispatchEvent('emoji_recent', { emoji, deleted: !add });
        });
    }
    pushRecentEmoji(emoji) {
        return this.modifyRecentEmoji(emoji, true);
    }
    deleteRecentEmoji(emoji) {
        return this.modifyRecentEmoji(emoji, false);
    }
    getCustomEmojiDocuments(docIds) {
        if (!docIds.length)
            return Promise.resolve([]);
        return this.apiManager.invokeApi('messages.getCustomEmojiDocuments', { document_id: docIds }).then((documents) => {
            return documents.map((doc) => {
                return this.appDocsManager.saveDoc(doc, {
                    type: 'customEmoji',
                    docId: doc.id
                });
            });
        }, () => {
            return new Array(docIds.length).fill(undefined);
        });
    }
    getCachedCustomEmojiDocuments(docIds) {
        return docIds.map((docId) => this.appDocsManager.getDoc(docId));
    }
    setDebouncedGetCustomEmojiDocuments() {
        if (this.getCustomEmojiDocumentsPromise || !this.getCustomEmojiDocumentPromises.size) {
            return;
        }
        this.getCustomEmojiDocumentsPromise = pause(0).then(() => {
            const allIds = [...this.getCustomEmojiDocumentPromises.keys()];
            const promises = [];
            do {
                const ids = allIds.splice(0, 100);
                const promise = this.getCustomEmojiDocuments(ids).then((docs) => {
                    const byId = new Map(docs.filter(Boolean).map((doc) => [String(doc.id), doc]));
                    for(const docId of ids) {
                        const deferred = this.getCustomEmojiDocumentPromises.get(docId);
                        if(!deferred) continue;
                        this.getCustomEmojiDocumentPromises.delete(docId);
                        deferred.resolve(byId.get(String(docId)));
                    }
                });
                promises.push(promise);
            } while (allIds.length);
            return Promise.all(promises);
        }).finally(() => {
            this.getCustomEmojiDocumentsPromise = undefined;
            this.setDebouncedGetCustomEmojiDocuments();
        });
    }
    getCustomEmojiDocument(id) {
        let promise = this.getCustomEmojiDocumentPromises.get(id);
        if (promise) {
            return promise;
        }
        const doc = this.appDocsManager.getDoc(id);
        if (doc) {
            return doc;
        }
        promise = deferredPromise();
        this.getCustomEmojiDocumentPromises.set(id, promise);
        this.setDebouncedGetCustomEmojiDocuments();
        return promise;
    }
    getCustomEmojis() {
        return this.appStickersManager.getEmojiStickers();
    }
    getEmojiKeywordsLanguages(langCodes = [App.langPackCode], {overwrite = false} = {}) {
        langCodes = [...new Set((Array.isArray(langCodes) ? langCodes : [langCodes]).filter(Boolean))];
        return this.apiManager.invokeApiSingleProcess({
            method: 'messages.getEmojiKeywordsLanguages',
            params: {lang_codes: langCodes},
            options: {
                cacheKey: JSON.stringify(langCodes),
                overwrite
            }
        });
    }
    getEmojiURL(langCode = App.langPackCode) {
        return this.apiManager.invokeApiSingle('messages.getEmojiURL', {
            lang_code: langCode
        });
    }
    getEmojiGroups(type, {hash = 0, overwrite = false} = {}) {
        var _a;
        var _b;
        const pushPremiumGroup = (groups) => {
            if (groups.some((group) => group._ === 'emojiGroupPremium')) {
                return;
            }
            groups.push({
                _: 'emojiGroupPremium',
                title: 'Premium',
                icon_emoji_id: '5269590556232664327'
            });
        };
        const cached = this.emojiGroups[type];
        if (cached && !overwrite && hash === 0) {
            return cached;
        }
        const method = type === 'stickers' ? 'messages.getEmojiStickerGroups' :
            type === 'esg' ? 'messages.getEmojiGroups' :
                type === 'status' ? 'messages.getEmojiStatusGroups' : 'messages.getEmojiProfilePhotoGroups';
        const promise = this.apiManager.invokeApiSingleProcess({
            method,
            params: {hash},
            options: {
                cacheKey: `${type}:${hash}`,
                overwrite
            },
            processResult: async(messagesEmojiGroups) => {
                assumeType(messagesEmojiGroups);
                if (type === 'esg' || type === 'stickers') {
                    pushPremiumGroup(messagesEmojiGroups.groups);
                }
                const documents = await Promise.all(messagesEmojiGroups.groups.map((emojiGroup) => this.getCustomEmojiDocument(emojiGroup.icon_emoji_id)));
                return this.emojiGroups[type] = messagesEmojiGroups.groups.map((group, idx) => {
                    return { group, document: documents[idx] };
                });
            }
        });
        if (hash === 0 && !overwrite) {
            this.emojiGroups[type] = promise;
        }
        return promise;
    }
    getEmojiStickerGroups(hash = 0, options) {
        return this.getEmojiGroups('stickers', Object.assign({}, options, {hash}));
    }
    searchCustomEmoji(emoticon) {
        return this.apiManager.invokeApiCacheable('messages.searchCustomEmoji', { hash: 0, emoticon }, { cacheSeconds: 3600, syncIfHasResult: true });
    }
}
AppEmojiManager.POPULAR_EMOJI = ['😂', '😘', '❤️', '😍', '😊', '😁', '👍', '☺️', '😔', '😄', '😭', '💋', '😒', '😳', '😜', '🙈', '😉', '😃', '😢', '😝', '😱', '😡', '😏', '😞', '😅', '😚', '🙊', '😌', '😀', '😋', '😆', '👌', '😐', '😕'];
