import {AppManager} from '@appManagers/manager';
import rootScope from '@lib/rootScope';
import LocalVault from '@/ugram/storage/localVault';
import {SpellcheckController, applyDomSpellcheck} from '@/ugram/spellcheck/rendererSpellcheck';

export default class AppSpellcheckManager extends AppManager {
  constructor(options = {}) {
    super();
    this.controller = new SpellcheckController({rootScope, ...options});
  }

  after() {
    this.controller.rootScope = this.rootScope;
    this.controller.vault = new LocalVault(this.getAccountNumber(), 'spellcheck');
    this.controller.statePromise = undefined;
    this.controller.state = undefined;
    this.controller._hydrateFromPreferences();
    applyDomSpellcheck(this.controller._enabled, this.controller._getDocument());
  }

  setPrefs(prefs) {
    return this.controller.setPrefs(prefs);
  }

  getSnapshot() {
    return this.controller.getSnapshot();
  }

  subscribe(listener) {
    return this.controller.subscribe(listener);
  }

  getStatus() {
    return this.controller.getStatus();
  }

  isEnabled() {
    return this.controller.isEnabled();
  }

  setEnabled(enabled) {
    return this.controller.setEnabled(enabled);
  }

  getAvailableLanguages() {
    return this.controller.getAvailableLanguages();
  }

  getLanguages() {
    return this.controller.getLanguages();
  }

  setLanguages(langs) {
    return this.controller.setLanguages(langs);
  }

  sync() {
    return this.controller.sync();
  }

  addWord(word) {
    return this.controller.addWord(word);
  }

  getState() {
    return this.controller.getState();
  }

  saveState() {
    return this.controller.saveState();
  }

  getDictionaries() {
    return this.controller.getDictionaries();
  }

  registerDictionary(dictionary) {
    return this.controller.registerDictionary(dictionary);
  }

  setDictionaryEnabled(dictionaryId, enabled) {
    return this.controller.setDictionaryEnabled(dictionaryId, enabled);
  }

  removeDictionary(dictionaryId) {
    return this.controller.removeDictionary(dictionaryId);
  }

  searchDictionaries(query) {
    return this.controller.searchDictionaries(query);
  }

  getCustomWords() {
    return this.controller.getCustomWords();
  }

  setCustomWord(word, enabled) {
    return this.controller.setCustomWord(word, enabled);
  }
}
