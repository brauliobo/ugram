var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AppManager } from '@lib/appManagers/manager';
export class AiTonesManager extends AppManager {
    constructor() {
        super();
        this.tones = [];
        /**
         * Maps tone name (if it's a default tone) or tone id to the tone object.
         */
        this.tonesMap = new Map();
        this.tonesHash = 0;
        this.isStale = true;
        this.clear = () => {
            this.tones = [];
            this.tonesMap.clear();
            this.tonesHash = 0;
            this.isStale = true;
            this.fetchingTonesPromise = undefined;
        };
        this.name = 'AiTonesManager';
    }
    after() {
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateAiComposeTones: () => {
                this.isStale = true;
            }
        });
    }
    getTones(forceFetch = false) {
        if (!this.isStale && !forceFetch && this.tones.length)
            return this.tones;
        if (this.fetchingTonesPromise)
            return this.fetchingTonesPromise;
        return this.fetchingTonesPromise = (() => __awaiter(this, void 0, void 0, function* () {
            const fetchedResult = yield this.fetchTones(this.tonesHash);
            this.isStale = false;
            if (!fetchedResult) {
                return this.tones; // not modified
            }
            this.tonesHash = fetchedResult.hash;
            this.tonesMap.clear();
            for (const tone of fetchedResult.tones) {
                if (tone._ === 'aiComposeToneDefault')
                    this.tonesMap.set(tone.tone, tone);
                else if (tone._ === 'aiComposeTone')
                    this.tonesMap.set(tone.id.toString(), tone);
            }
            return this.tones = fetchedResult.tones;
        }))().finally(() => {
            this.fetchingTonesPromise = undefined;
        });
    }
    fetchTones(hash) {
        return __awaiter(this, void 0, void 0, function* () {
            const result = yield this.apiManager.invokeApi('aicompose.getTones', { hash });
            if (result._ === 'aicompose.tonesNotModified')
                return;
            this.appUsersManager.saveApiUsers(result.users);
            return {
                tones: result.tones,
                hash: result.hash
            };
        });
    }
    getToneInput(tone) {
        if (tone._ === 'aiComposeToneDefault')
            return { _: 'inputAiComposeToneDefault', tone: tone.tone };
        if (tone._ === 'aiComposeTone')
            return { _: 'inputAiComposeToneID', id: tone.id, access_hash: tone.access_hash };
        return undefined;
    }
    createTone(_a) {
        return __awaiter(this, arguments, void 0, function* ({ displayAuthor, emojiId, title, prompt }) {
            const createdTone = yield this.apiManager.invokeApi('aicompose.createTone', {
                display_author: displayAuthor,
                emoji_id: emojiId,
                title,
                prompt
            });
            this.isStale = true;
            this.tones.unshift(createdTone);
            if (createdTone._ === 'aiComposeTone')
                this.tonesMap.set(createdTone.id.toString(), createdTone);
            return createdTone;
        });
    }
    editTone(_a) {
        return __awaiter(this, arguments, void 0, function* ({ toneId, displayAuthor, emojiId, title, prompt }) {
            const tone = this.tonesMap.get(toneId.toString());
            if ((tone === null || tone === void 0 ? void 0 : tone._) !== 'aiComposeTone')
                return;
            const updatedTone = yield this.apiManager.invokeApi('aicompose.updateTone', {
                tone: this.getToneInput(tone),
                display_author: displayAuthor,
                emoji_id: emojiId,
                title,
                prompt
            });
            this.isStale = true;
            if (updatedTone._ === 'aiComposeTone')
                this.tonesMap.set(updatedTone.id.toString(), updatedTone);
            const index = this.tones.findIndex(t => t._ === 'aiComposeTone' && t.id.toString() === toneId.toString());
            if (index !== -1)
                this.tones[index] = updatedTone;
            return updatedTone;
        });
    }
    saveToneById(toneId, unsave) {
        return __awaiter(this, void 0, void 0, function* () {
            const tone = this.tonesMap.get(toneId.toString());
            if (!tone)
                return;
            yield this.saveTone(tone, unsave);
        });
    }
    saveTone(tone, unsave) {
        return __awaiter(this, void 0, void 0, function* () {
            if (tone._ !== 'aiComposeTone')
                return;
            yield this.apiManager.invokeApi('aicompose.saveTone', {
                tone: this.getToneInput(tone),
                unsave
            });
            if (unsave) {
                this.tones = this.tones.filter(t => t._ !== 'aiComposeTone' || t.id.toString() !== tone.id.toString());
                this.tonesMap.delete(tone.id.toString());
            }
            this.isStale = true;
        });
    }
    deleteTone(toneId) {
        return __awaiter(this, void 0, void 0, function* () {
            const tone = this.tonesMap.get(toneId.toString());
            if ((tone === null || tone === void 0 ? void 0 : tone._) !== 'aiComposeTone')
                return;
            yield this.apiManager.invokeApi('aicompose.deleteTone', {
                tone: this.getToneInput(tone)
            });
            this.tones = this.tones.filter(tone => tone._ !== 'aiComposeTone' || tone.id.toString() !== toneId.toString());
            this.tonesMap.delete(toneId.toString());
            this.isStale = true;
        });
    }
    removeSavedTone(toneId) {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.saveToneById(toneId, true);
        });
    }
    composeMessageWithAi(_a) {
        return __awaiter(this, arguments, void 0, function* ({ text, toneNameOrId, proofRead, translateTo, emojify }) {
            const tone = toneNameOrId ? this.tonesMap.get(toneNameOrId) : undefined;
            try {
                const result = yield this.apiManager.invokeApi('messages.composeMessageWithAI', {
                    text,
                    emojify,
                    translate_to_lang: translateTo,
                    tone: tone ? this.getToneInput(tone) : undefined,
                    proofread: proofRead
                });
                return {
                    ok: true,
                    data: {
                        resultText: result.result_text,
                        diffText: result.diff_text
                    }
                };
            }
            catch (e) {
                const error = e;
                return {
                    ok: false,
                    isPremiumFlood: (error === null || error === void 0 ? void 0 : error.type) === 'AICOMPOSE_FLOOD_PREMIUM'
                };
            }
        });
    }
    getToneBySlug(toneSlug) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.isStale) {
                const tone = this.tones.find(tone => tone._ === 'aiComposeTone' && tone.slug === toneSlug);
                if ((tone === null || tone === void 0 ? void 0 : tone._) === 'aiComposeTone')
                    return tone;
            }
            const result = yield this.apiManager.invokeApi('aicompose.getTone', {
                tone: {
                    _: 'inputAiComposeToneSlug',
                    slug: toneSlug
                }
            });
            if (result._ === 'aicompose.tonesNotModified' || !result.tones.length)
                return;
            const tone = result.tones[0];
            if (tone._ !== 'aiComposeTone')
                return;
            return tone;
        });
    }
    fetchExample(tone, exampleNum) {
        return this.apiManager.invokeApi('aicompose.getToneExample', {
            tone: {
                _: 'inputAiComposeToneID',
                id: tone.id,
                access_hash: tone.access_hash
            },
            num: exampleNum
        });
    }
}
