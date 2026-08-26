import {AppManager} from '@appManagers/manager';
import LocalVault from '@/ugram/storage/localVault';

const EMPTY_STATE = {
    customWords: [],
    dictionaries: [],
    enabled: []
};

function normalizeWord(word) {
    return typeof word === 'string' ? word.trim().toLocaleLowerCase() : '';
}

export default class AppSpellcheckManager extends AppManager {
    after() {
        this.vault = new LocalVault(this.getAccountNumber(), 'spellcheck');
        this.statePromise = undefined;
        this.state = undefined;
    }
    async getState() {
        if (this.state) return this.state;
        if (!this.statePromise) {
            this.statePromise = this.vault.get('state').then((state) => {
                this.state = {
                    customWords: [...new Set(state?.customWords?.map(normalizeWord).filter(Boolean) || EMPTY_STATE.customWords)],
                    dictionaries: Array.isArray(state?.dictionaries) ? state.dictionaries : [],
                    enabled: [...new Set(state?.enabled?.map(String) || EMPTY_STATE.enabled)]
                };
                return this.state;
            });
        }
        return this.statePromise;
    }
    getStatus() {
        const supported = typeof document !== 'undefined' && 'spellcheck' in document.createElement('textarea');
        return {
            backend: 'browser',
            reason: supported ? undefined : 'BROWSER_SPELLCHECK_UNAVAILABLE',
            supported
        };
    }
    async saveState() {
        await this.vault.set('state', this.state);
        this.rootScope.dispatchEvent('spellcheck_update', this.state);
        return this.state;
    }
    async getDictionaries() {
        const state = await this.getState();
        return state.dictionaries.map((dictionary) => ({
            ...dictionary,
            enabled: state.enabled.includes(String(dictionary.id))
        }));
    }
    async registerDictionary(dictionary) {
        if (!dictionary?.id || !dictionary?.language) return undefined;
        const state = await this.getState();
        const entry = {
            id: String(dictionary.id),
            language: String(dictionary.language),
            name: String(dictionary.name || dictionary.language),
            version: dictionary.version ? String(dictionary.version) : undefined
        };
        const index = state.dictionaries.findIndex((item) => String(item.id) === entry.id);
        if (index === -1) state.dictionaries.push(entry);
        else state.dictionaries[index] = entry;
        await this.saveState();
        return entry;
    }
    async setDictionaryEnabled(dictionaryId, enabled) {
        const state = await this.getState();
        const id = String(dictionaryId);
        state.enabled = state.enabled.filter((item) => item !== id);
        if (enabled) state.enabled.push(id);
        await this.saveState();
        return enabled;
    }
    async removeDictionary(dictionaryId) {
        const state = await this.getState();
        const id = String(dictionaryId);
        state.dictionaries = state.dictionaries.filter((item) => String(item.id) !== id);
        state.enabled = state.enabled.filter((item) => item !== id);
        await this.saveState();
    }
    async searchDictionaries(query = '') {
        const normalizedQuery = String(query).trim().toLocaleLowerCase();
        const dictionaries = await this.getDictionaries();
        return normalizedQuery ? dictionaries.filter((dictionary) => `${dictionary.name} ${dictionary.language}`.toLocaleLowerCase().includes(normalizedQuery)) : dictionaries;
    }
    async getCustomWords() {
        const state = await this.getState();
        return state.customWords.slice();
    }
    async setCustomWord(word, enabled = true) {
        const normalizedWord = normalizeWord(word);
        if (!normalizedWord) return false;
        const state = await this.getState();
        state.customWords = state.customWords.filter((item) => item !== normalizedWord);
        if (enabled) state.customWords.push(normalizedWord);
        await this.saveState();
        return enabled;
    }
}
