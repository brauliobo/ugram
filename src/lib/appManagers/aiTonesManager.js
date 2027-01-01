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
        return this.fetchingTonesPromise = (async() => {
            const fetchedResult = await this.fetchTones(this.tonesHash);
            this.isStale = false;
            if (!fetchedResult) {
                return this.tones; // not modified
            }
            this.tonesHash = fetchedResult.hash;
            for (const prev of this.tones) {
                if (prev._ === 'aiComposeToneDefault')
                    this.tonesMap.delete(prev.tone);
                else if (prev._ === 'aiComposeTone')
                    this.tonesMap.delete(prev.id.toString());
            }
            for (const tone of fetchedResult.tones) {
                if (tone._ === 'aiComposeToneDefault')
                    this.tonesMap.set(tone.tone, tone);
                else if (tone._ === 'aiComposeTone')
                    this.tonesMap.set(tone.id.toString(), tone);
            }
            return this.tones = fetchedResult.tones;
        })().finally(() => {
            this.fetchingTonesPromise = undefined;
        });
    }
    async fetchTones(hash) {
        const result = await this.apiManager.invokeApi('aicompose.getTones', { hash });
        if (result._ === 'aicompose.tonesNotModified')
            return;
        this.appUsersManager.saveApiUsers(result.users);
        return {
            tones: result.tones,
            hash: result.hash
        };
    }
    getToneInput(tone) {
        if (tone._ === 'aiComposeToneDefault')
            return { _: 'inputAiComposeToneDefault', tone: tone.tone };
        if (tone._ === 'aiComposeTone')
            return { _: 'inputAiComposeToneID', id: tone.id, access_hash: tone.access_hash };
        return undefined;
    }
    async createTone({ displayAuthor, emojiId, title, prompt }) {
        const createdTone = await this.apiManager.invokeApi('aicompose.createTone', {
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
    }
    async editTone({ toneId, displayAuthor, emojiId, title, prompt }) {
        const tone = this.tonesMap.get(toneId.toString());
        if ((tone === null || tone === void 0 ? void 0 : tone._) !== 'aiComposeTone')
            return;
        const updatedTone = await this.apiManager.invokeApi('aicompose.updateTone', {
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
    }
    async setToneSaved({ toneId, saved }) {
        const target = this.tonesMap.get(toneId.toString());
        if (!target || target._ !== 'aiComposeTone')
            return;
        const unsave = !saved;
        await this.apiManager.invokeApi('aicompose.saveTone', {
            tone: this.getToneInput(target),
            unsave
        });
        if (unsave) {
            this.tones = this.tones.filter(t => t._ !== 'aiComposeTone' || t.id.toString() !== target.id.toString());
            this.tonesMap.delete(target.id.toString());
        }
        this.isStale = true;
    }
    async deleteTone(toneId) {
        const tone = this.tonesMap.get(toneId.toString());
        if ((tone === null || tone === void 0 ? void 0 : tone._) !== 'aiComposeTone')
            return;
        await this.apiManager.invokeApi('aicompose.deleteTone', {
            tone: this.getToneInput(tone)
        });
        this.tones = this.tones.filter(tone => tone._ !== 'aiComposeTone' || tone.id.toString() !== toneId.toString());
        this.tonesMap.delete(toneId.toString());
        this.isStale = true;
    }
    async composeMessageWithAi({text, richDocument, toneNameOrId, proofRead, translateTo, emojify}) {
        const tone = toneNameOrId ? this.tonesMap.get(toneNameOrId) : undefined;
        try {
            if(richDocument) {
                const {result} = await this.appMessagesManager.composeRichMessageWithAI({
                    text: richDocument,
                    proofread: proofRead,
                    emojify,
                    translateToLang: translateTo,
                    tone: tone && this.getToneInput(tone)
                });
                return {ok: true, data: {richDocument: result}};
            }
            const result = await this.apiManager.invokeApi('messages.composeMessageWithAI', {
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
    }
    async getToneBySlug(toneSlug) {
        if (!this.isStale) {
            const tone = this.tones.find(tone => tone._ === 'aiComposeTone' && tone.slug === toneSlug);
            if ((tone === null || tone === void 0 ? void 0 : tone._) === 'aiComposeTone')
                return tone;
        }
        const result = await this.apiManager.invokeApi('aicompose.getTone', {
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
        this.tonesMap.set(tone.id.toString(), tone);
        return tone;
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
