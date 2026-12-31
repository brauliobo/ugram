import {AppManager} from '@appManagers/manager';
import rootScope from '@lib/rootScope';
import LocalVault from '@/ugram/storage/localVault';
import {getPlatformSpellcheck} from '@/ugram/platform';

export const SPELLCHECK_PREFS_NAMESPACE = 'spellcheck';

const EMPTY_VAULT_STATE = {
  customWords: [],
  dictionaries: [],
  enabled: []
};

function normalizeWord(word) {
  return typeof word === 'string' ? word.trim().toLocaleLowerCase() : '';
}

export function normalizeSpellcheckLanguages(languages) {
  if(!Array.isArray(languages)) {
    return [];
  }
  const seen = new Set();
  const result = [];
  for(const entry of languages) {
    if(typeof entry !== 'string') {
      continue;
    }
    const trimmed = entry.trim();
    if(!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if(seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function normalizeSearchValue(value) {
  return String(value || '')
    .trim()
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '');
}

export function formatSpellcheckLanguageLabel(code, displayLocale = 'en') {
  const trimmed = typeof code === 'string' ? code.trim() : '';
  if(!trimmed) {
    return '';
  }
  if(typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
    try {
      const displayNames = new Intl.DisplayNames([displayLocale || 'en'], {type: 'language'});
      const formatted = displayNames.of(trimmed);
      if(formatted && formatted.toLowerCase() !== trimmed.toLowerCase()) {
        return formatted;
      }
    } catch(_err) {
      // Fallback to raw locale code when Intl.DisplayNames rejects a tag.
    }
  }
  return trimmed;
}

export function filterAndSortSpellcheckLanguages(availableLanguages, enabledLanguages = [], query = '', displayLocale = 'en') {
  const normalizedAvailable = normalizeSpellcheckLanguages(availableLanguages);
  const enabledSet = new Set(normalizeSpellcheckLanguages(enabledLanguages).map((code) => code.toLowerCase()));
  const normalizedQuery = normalizeSearchValue(query);

  const items = normalizedAvailable.map((code) => ({
    code,
    label: formatSpellcheckLanguageLabel(code, displayLocale),
    enabled: enabledSet.has(code.toLowerCase())
  }));

  const filtered = normalizedQuery
    ? items.filter(({code, label}) =>
      normalizeSearchValue(code).includes(normalizedQuery) ||
      normalizeSearchValue(label).includes(normalizedQuery)
    )
    : items;

  filtered.sort((a, b) => {
    if(a.enabled !== b.enabled) {
      return a.enabled ? -1 : 1;
    }
    return a.label.localeCompare(b.label) || a.code.localeCompare(b.code);
  });

  return filtered;
}

export function getPlatformSpellcheckBridge(win = typeof window !== 'undefined' ? window : undefined) {
  return getPlatformSpellcheck(win);
}

export function getElectronSpellcheckBridge(win = typeof window !== 'undefined' ? window : undefined) {
  return getPlatformSpellcheckBridge(win);
}

export function applyDomSpellcheck(enabled, doc = typeof document !== 'undefined' ? document : undefined) {
  if(!doc) {
    return;
  }
  const boolValue = Boolean(enabled);
  const attrValue = boolValue ? 'true' : 'false';

  if(doc.documentElement) {
    doc.documentElement.spellcheck = boolValue;
    doc.documentElement.setAttribute('spellcheck', attrValue);
    if(doc.documentElement.dataset) {
      doc.documentElement.dataset.spellcheck = attrValue;
    }
  }

  if(doc.body) {
    doc.body.spellcheck = boolValue;
    doc.body.setAttribute('spellcheck', attrValue);
  }

  if(typeof doc.querySelectorAll === 'function') {
    const composers = doc.querySelectorAll('.input-message-input, [contenteditable="true"].input-field-input');
    for(const el of composers) {
      el.spellcheck = boolValue;
      el.setAttribute('spellcheck', attrValue);
    }
  }
}

function getBrowserFallbackLanguages(nav = typeof navigator !== 'undefined' ? navigator : undefined) {
  if(!nav) {
    return [];
  }
  if(Array.isArray(nav.languages) && nav.languages.length > 0) {
    return normalizeSpellcheckLanguages(nav.languages);
  }
  if(typeof nav.language === 'string' && nav.language.trim()) {
    return normalizeSpellcheckLanguages([nav.language]);
  }
  return [];
}

export default class AppSpellcheckManager extends AppManager {
  constructor(options = {}) {
    super();
    this._prefs = options.prefs || null;
    this._getBridge = typeof options.getBridge === 'function'
      ? options.getBridge
      : () => getElectronSpellcheckBridge();
    this._getDocument = typeof options.getDocument === 'function'
      ? options.getDocument
      : () => (typeof document !== 'undefined' ? document : undefined);
    this._getNavigator = typeof options.getNavigator === 'function'
      ? options.getNavigator
      : () => (typeof navigator !== 'undefined' ? navigator : undefined);
    this._listeners = new Set();
    this._availableLanguages = [];
    if(options.rootScope) {
      this.rootScope = options.rootScope;
    }
    this._hydrateFromPreferences();
  }

  after() {
    this.vault = new LocalVault(this.getAccountNumber(), 'spellcheck');
    this.statePromise = undefined;
    this.state = undefined;
    this._hydrateFromPreferences();
    applyDomSpellcheck(this._enabled, this._getDocument());
  }

  setPrefs(prefs) {
    this._prefs = prefs || null;
    this._hydrateFromPreferences();
  }

  _readStoredPrefs() {
    if(!this._prefs) {
      return null;
    }
    const stored = this._prefs.getNamespace(SPELLCHECK_PREFS_NAMESPACE, {fallback: null});
    if(!stored || typeof stored !== 'object') {
      return null;
    }
    return {
      enabled: typeof stored.enabled === 'boolean' ? stored.enabled : true,
      languages: normalizeSpellcheckLanguages(stored.languages)
    };
  }

  _hydrateFromPreferences() {
    const stored = this._readStoredPrefs();
    this._hasStoredPrefs = Boolean(stored);
    this._enabled = stored ? stored.enabled : true;
    this._languages = stored ? stored.languages : [];
  }

  _persistPreferences() {
    this._hasStoredPrefs = true;
    if(this._prefs) {
      this._prefs.setNamespace(SPELLCHECK_PREFS_NAMESPACE, {
        enabled: this._enabled,
        languages: [...this._languages]
      });
    }
  }

  _emitPreferenceChange() {
    const snapshot = this.getSnapshot();
    const dispatcher = this.rootScope || rootScope;
    dispatcher?.dispatchEvent?.('spellcheck_update', snapshot);
    for(const listener of [...this._listeners]) {
      try {
        listener(snapshot);
      } catch(_err) {}
    }
  }

  getBridge() {
    return this._getBridge();
  }

  getSnapshot() {
    return {
      backend: this.getBridge() ? 'electron' : 'browser',
      enabled: this._enabled,
      languages: [...this._languages],
      availableLanguages: [...this._availableLanguages]
    };
  }

  subscribe(listener) {
    if(typeof listener !== 'function') {
      return () => {};
    }
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  getStatus() {
    const bridge = this.getBridge();
    if(bridge) {
      return {
        backend: 'electron',
        reason: undefined,
        supported: true
      };
    }
    const doc = this._getDocument();
    const supported = Boolean(doc && typeof doc.createElement === 'function' && 'spellcheck' in doc.createElement('textarea'));
    return {
      backend: 'browser',
      reason: supported ? undefined : 'BROWSER_SPELLCHECK_UNAVAILABLE',
      supported
    };
  }

  isEnabled() {
    const stored = this._readStoredPrefs();
    if(stored) {
      this._enabled = stored.enabled;
      this._hasStoredPrefs = true;
    }
    return this._enabled;
  }

  async setEnabled(enabled) {
    const nextEnabled = Boolean(enabled);
    this._enabled = nextEnabled;
    this._persistPreferences();

    const bridge = this.getBridge();
    if(bridge && typeof bridge.setEnabled === 'function') {
      try {
        const result = await bridge.setEnabled(nextEnabled);
        if(result && typeof result.enabled === 'boolean') {
          this._enabled = result.enabled;
        }
        if(Array.isArray(result?.availableLanguages)) {
          this._availableLanguages = normalizeSpellcheckLanguages(result.availableLanguages);
        }
      } catch(_err) {
        // Keep local preference and DOM fallback active if IPC fails.
      }
    }

    applyDomSpellcheck(this._enabled, this._getDocument());
    this._emitPreferenceChange();
    return this._enabled;
  }

  async getAvailableLanguages() {
    const bridge = this.getBridge();
    if(bridge) {
      try {
        if(typeof bridge.getAvailableLanguages === 'function') {
          const langs = await bridge.getAvailableLanguages();
          this._availableLanguages = normalizeSpellcheckLanguages(langs);
          return [...this._availableLanguages];
        }
        if(typeof bridge.getState === 'function') {
          const state = await bridge.getState();
          this._availableLanguages = normalizeSpellcheckLanguages(state?.availableLanguages);
          return [...this._availableLanguages];
        }
      } catch(_err) {
        return [...this._availableLanguages];
      }
    }
    this._availableLanguages = [];
    return [];
  }

  async getLanguages() {
    const stored = this._readStoredPrefs();
    if(stored) {
      this._languages = stored.languages;
      this._hasStoredPrefs = true;
    }

    const bridge = this.getBridge();
    if(bridge) {
      try {
        let nativeLanguages = null;
        if(typeof bridge.getLanguages === 'function') {
          nativeLanguages = normalizeSpellcheckLanguages(await bridge.getLanguages());
        } else if(typeof bridge.getState === 'function') {
          const state = await bridge.getState();
          nativeLanguages = normalizeSpellcheckLanguages(state?.languages);
        }
        if(nativeLanguages && (!this._hasStoredPrefs || this._languages.length === 0)) {
          this._languages = nativeLanguages;
        }
      } catch(_err) {
        // Fall back to locally persisted languages.
      }
      return [...this._languages];
    }

    if(this._languages.length > 0) {
      return [...this._languages];
    }

    return getBrowserFallbackLanguages(this._getNavigator());
  }

  async setLanguages(langs) {
    let nextLanguages = normalizeSpellcheckLanguages(langs);
    const bridge = this.getBridge();

    if(bridge && typeof bridge.setLanguages === 'function') {
      try {
        const result = await bridge.setLanguages(nextLanguages);
        if(Array.isArray(result)) {
          nextLanguages = normalizeSpellcheckLanguages(result);
        } else if(Array.isArray(result?.languages)) {
          nextLanguages = normalizeSpellcheckLanguages(result.languages);
        }
        if(Array.isArray(result?.availableLanguages)) {
          this._availableLanguages = normalizeSpellcheckLanguages(result.availableLanguages);
        }
      } catch(_err) {
        // Preserve requested list locally when IPC fails.
      }
    }

    this._languages = nextLanguages;
    this._persistPreferences();
    this._emitPreferenceChange();
    return [...this._languages];
  }

  async sync() {
    this._hydrateFromPreferences();
    const bridge = this.getBridge();

    if(bridge) {
      try {
        if(typeof bridge.getState === 'function') {
          const nativeState = await bridge.getState();
          if(nativeState && typeof nativeState === 'object') {
            if(Array.isArray(nativeState.availableLanguages)) {
              this._availableLanguages = normalizeSpellcheckLanguages(nativeState.availableLanguages);
            }
            if(!this._hasStoredPrefs) {
              if(typeof nativeState.enabled === 'boolean') {
                this._enabled = nativeState.enabled;
              }
              if(Array.isArray(nativeState.languages)) {
                this._languages = normalizeSpellcheckLanguages(nativeState.languages);
              }
              this._persistPreferences();
            } else {
              if(typeof bridge.setEnabled === 'function' && nativeState.enabled !== this._enabled) {
                await bridge.setEnabled(this._enabled);
              }
              if(typeof bridge.setLanguages === 'function' && this._languages.length > 0) {
                const nativeLangs = normalizeSpellcheckLanguages(nativeState.languages);
                const same = nativeLangs.length === this._languages.length &&
                  nativeLangs.every((code, idx) => code.toLowerCase() === this._languages[idx].toLowerCase());
                if(!same) {
                  await bridge.setLanguages(this._languages);
                }
              } else if(this._languages.length === 0 && Array.isArray(nativeState.languages)) {
                this._languages = normalizeSpellcheckLanguages(nativeState.languages);
              }
            }
          }
        } else {
          await this.getAvailableLanguages();
          await this.getLanguages();
        }
      } catch(_err) {
        // Degrade gracefully when Electron IPC is unavailable.
      }
    } else {
      this._availableLanguages = [];
    }

    applyDomSpellcheck(this._enabled, this._getDocument());
    return this.getSnapshot();
  }

  async addWord(word) {
    const trimmed = typeof word === 'string' ? word.trim() : '';
    if(!trimmed) {
      return false;
    }
    const bridge = this.getBridge();
    let nativeAdded = false;
    if(bridge && typeof bridge.addWord === 'function') {
      try {
        nativeAdded = Boolean(await bridge.addWord(trimmed));
      } catch(_err) {
        nativeAdded = false;
      }
    }
    if(this.vault) {
      await this.setCustomWord(trimmed, true);
    }
    return nativeAdded || true;
  }

  async getState() {
    if(this.state) {
      return this.state;
    }
    if(!this.statePromise) {
      this.statePromise = (this.vault ? this.vault.get('state') : Promise.resolve(undefined)).then((state) => {
        this.state = {
          customWords: [...new Set(state?.customWords?.map(normalizeWord).filter(Boolean) || EMPTY_VAULT_STATE.customWords)],
          dictionaries: Array.isArray(state?.dictionaries) ? state.dictionaries : [],
          enabled: [...new Set(state?.enabled?.map(String) || EMPTY_VAULT_STATE.enabled)]
        };
        return this.state;
      });
    }
    return this.statePromise;
  }

  async saveState() {
    if(this.vault) {
      await this.vault.set('state', this.state);
    }
    const dispatcher = this.rootScope || rootScope;
    dispatcher?.dispatchEvent?.('spellcheck_update', this.state);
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
    if(!dictionary?.id || !dictionary?.language) {
      return undefined;
    }
    const state = await this.getState();
    const entry = {
      id: String(dictionary.id),
      language: String(dictionary.language),
      name: String(dictionary.name || dictionary.language),
      version: dictionary.version ? String(dictionary.version) : undefined
    };
    const index = state.dictionaries.findIndex((item) => String(item.id) === entry.id);
    if(index === -1) {
      state.dictionaries.push(entry);
    } else {
      state.dictionaries[index] = entry;
    }
    await this.saveState();
    return entry;
  }

  async setDictionaryEnabled(dictionaryId, enabled) {
    const state = await this.getState();
    const id = String(dictionaryId);
    state.enabled = state.enabled.filter((item) => item !== id);
    if(enabled) {
      state.enabled.push(id);
    }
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
    return normalizedQuery
      ? dictionaries.filter((dictionary) => `${dictionary.name} ${dictionary.language}`.toLocaleLowerCase().includes(normalizedQuery))
      : dictionaries;
  }

  async getCustomWords() {
    const state = await this.getState();
    return state.customWords.slice();
  }

  async setCustomWord(word, enabled = true) {
    const normalizedWord = normalizeWord(word);
    if(!normalizedWord) {
      return false;
    }
    const state = await this.getState();
    state.customWords = state.customWords.filter((item) => item !== normalizedWord);
    if(enabled) {
      state.customWords.push(normalizedWord);
    }
    await this.saveState();
    return enabled;
  }
}

export function createRendererSpellcheckManager(options = {}) {
  return new AppSpellcheckManager({
    rootScope,
    ...options
  });
}

export const rendererSpellcheckManager = createRendererSpellcheckManager();
