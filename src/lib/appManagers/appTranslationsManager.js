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
import makeError from '@helpers/makeError';
import pause from '@helpers/schedulers/pause';
import { AppManager } from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
// ! possible race-condition if message was edited while translation is in progress
const MAX_MESSAGES_PER_REQUEST = 20;
export default class AppTranslationsManager extends AppManager {
    constructor() {
        super(...arguments);
        this.translateTextBatch = {};
        this.triedToTranslateMessages = new Map();
        this.summaries = {};
        this.processTextWithEntities = (textWithEntities) => {
            this.appMessagesManager.wrapMessageEntities(textWithEntities);
            return textWithEntities;
        };
    }
    hasTriedToTranslateMessage(peerId, mid) {
        return this.triedToTranslateMessages.has(`${peerId}_${mid}`);
    }
    resetMessageTranslations(peerId, mid) {
        const key = `${peerId}_${mid}`;
        const languages = this.triedToTranslateMessages.get(key);
        if (!languages) {
            return;
        }
        for (const lang of languages) {
            const batch = this.translateTextBatch[lang];
            if (!batch) {
                continue;
            }
            const map = batch.messages.get(peerId);
            if (!map) {
                continue;
            }
            map.delete(mid);
        }
        this.triedToTranslateMessages.delete(key);
    }
    batchTranslation(lang, map, getParams, noCaching) {
        if (!map || ![...map.values()].some((v) => v instanceof Promise)) {
            return;
        }
        return pause(0).then(() => __awaiter(this, void 0, void 0, function* () {
            const doingEntries = [...map.entries()].filter(([mid, v]) => v instanceof Promise).slice(0, MAX_MESSAGES_PER_REQUEST);
            const doingMap = new Map(doingEntries);
            const doingKeys = doingEntries.map(([mid]) => mid);
            const result = yield this.apiManager.invokeApi('messages.translateText', Object.assign(Object.assign({}, getParams(doingKeys)), { to_lang: lang })).catch((err) => {
                doingKeys.forEach((key) => {
                    const deferred = doingMap.get(key);
                    map.delete(key);
                    deferred.reject(err);
                });
                return undefined;
            });
            if (result)
                result.result.forEach((textWithEntities, idx) => {
                    this.processTextWithEntities(textWithEntities);
                    const key = doingKeys[idx];
                    const deferred = doingMap.get(key);
                    if (noCaching)
                        map.delete(key);
                    else
                        map.set(key, textWithEntities);
                    deferred.resolve(textWithEntities);
                });
        }));
    }
    batchMessageTranslation(lang, peerId) {
        const batch = this.translateTextBatch[lang];
        if (!batch || batch.messagesPromises.get(peerId)) {
            return;
        }
        const map = batch.messages.get(peerId);
        const promise = this.batchTranslation(lang, map, (mids) => ({
            peer: this.appPeersManager.getInputPeerById(peerId),
            id: mids.map((mid) => getServerMessageId(mid))
        }));
        promise && batch.messagesPromises.set(peerId, promise);
        promise === null || promise === void 0 ? void 0 : promise.then(() => {
            batch.messagesPromises.delete(peerId);
            this.batchMessageTranslation(lang, peerId);
        });
    }
    batchTextTranslation(lang) {
        var _a;
        const batch = this.translateTextBatch[lang];
        if (!batch || batch.textPromise) {
            return;
        }
        const map = batch.text;
        const promise = this.batchTranslation(lang, map, (keys) => ({
            text: keys.map((key) => (Object.assign({ entities: [] }, JSON.parse(key))))
        }), true);
        promise && (batch.textPromise = promise);
        (_a = batch.textPromise) === null || _a === void 0 ? void 0 : _a.then(() => {
            batch.textPromise = undefined;
            this.batchTextTranslation(lang);
        });
    }
    translateText(options) {
        var _a;
        var _b, _c;
        if (this.appUgramManager.usesLocalTranslation()) {
            if ('text' in options) {
                return options.text;
            }
            const message = this.appMessagesManager.getMessageByPeer(options.peerId, options.mid);
            return {
                _: 'textWithEntities',
                text: (message === null || message === void 0 ? void 0 : message._) === 'message' ? message.message : '',
                entities: (message === null || message === void 0 ? void 0 : message._) === 'message' ? message.entities || [] : []
            };
        }
        (_a = (_b = this.translateTextBatch)[_c = options.lang]) !== null && _a !== void 0 ? _a : (_b[_c] = { text: new Map(), messages: new Map(), messagesPromises: new Map() });
        const batch = this.translateTextBatch[options.lang];
        const isMessage = 'peerId' in options;
        if (isMessage) {
            const message = this.appMessagesManager.getMessageByPeer(options.peerId, options.mid);
            if (this.appMessagesManager.isEphemeralMessageId(options.mid) && !message) {
                return Promise.reject(makeError('MESSAGE_ID_INVALID'));
            }
            if (this.appMessagesManager.isEphemeralMessage(message)) {
                return this.translateText({
                    text: {
                        _: 'textWithEntities',
                        text: message.message,
                        entities: message.entities || []
                    },
                    lang: options.lang,
                    onlyCache: options.onlyCache
                });
            }
            let map = batch.messages.get(options.peerId);
            if (!map) {
                batch.messages.set(options.peerId, map = new Map());
            }
            let promise = map.get(options.mid);
            if (promise || options.onlyCache) {
                return promise;
            }
            promise = deferredPromise();
            map.set(options.mid, promise);
            const key = `${options.peerId}_${options.mid}`;
            let tried = this.triedToTranslateMessages.get(key);
            if (!tried) {
                this.triedToTranslateMessages.set(key, tried = new Set());
            }
            tried.add(options.lang);
            this.batchMessageTranslation(options.lang, options.peerId);
            return promise;
        }
        else {
            const key = JSON.stringify({
                _: 'textWithEntities',
                text: options.text.text,
                entities: this.getInputEntities(options.text.entities)
            });
            let promise = batch.text.get(key);
            if (promise || options.onlyCache) {
                return promise;
            }
            promise = deferredPromise();
            batch.text.set(key, promise);
            this.batchTextTranslation(options.lang);
            return promise;
        }
    }
    togglePeerTranslations(peerId, disabled) {
        this.appProfileManager.modifyCachedFullPeer(peerId, (fullPeer) => {
            if (!('pFlags' in fullPeer)) {
                return false;
            }
            if (disabled)
                fullPeer.pFlags.translations_disabled = true;
            else
                delete fullPeer.pFlags.translations_disabled;
        });
        return this.apiManager.invokeApi('messages.togglePeerTranslations', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            disabled
        });
    }
    summarizeText({ peerId, mid, lang }) {
        var _a, _b;
        var _c, _d;
        if (this.appMessagesManager.isEphemeralMessageId(mid) ||
            this.appMessagesManager.isEphemeralMessage(this.appMessagesManager.getMessageByPeer(peerId, mid))) {
            return Promise.reject(makeError('UNKNOWN'));
        }
        let promise = ((_b = (_d = ((_a = (_c = this.summaries)[peerId]) !== null && _a !== void 0 ? _a : (_c[peerId] = {})))[mid]) !== null && _b !== void 0 ? _b : (_d[mid] = {}))[lang];
        if (promise) {
            return promise;
        }
        this.summaries[peerId][mid][lang] = promise = this.apiManager.invokeApi('messages.summarizeText', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            id: getServerMessageId(mid),
            to_lang: lang
        }) /* .then(() => {
          throw makeError('SUMMARY_FLOOD_PREMIUM');
        }) */;
        promise.then((textWithEntities) => {
            if (this.summaries[peerId][mid][lang] === promise) {
                this.summaries[peerId][mid][lang] = textWithEntities;
            }
        });
        return promise;
    }
    clearSummaries(peerId, mid) {
        const summaries = this.summaries[peerId];
        if (!summaries) {
            return;
        }
        if (mid) {
            delete summaries[mid];
        }
        else {
            delete this.summaries[peerId];
        }
    }
    getInputEntities(entities) {
        var _a;
        return entities ? ((_a = this.appMessagesManager.getInputEntities(entities)) === null || _a === void 0 ? void 0 : _a.filter((entity) => entity._ !== 'messageEntityEmoji')) || [] : [];
    }
}
