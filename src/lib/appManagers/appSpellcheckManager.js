import {AppManager} from '@appManagers/manager';
import rootScope from '@lib/rootScope';
import LocalVault from '@/ugram/storage/localVault';
import {
  SPELLCHECK_PREFS_NAMESPACE,
  SpellcheckController,
  applyDomSpellcheck,
  filterAndSortSpellcheckLanguages,
  formatSpellcheckLanguageLabel,
  getElectronSpellcheckBridge,
  getPlatformSpellcheckBridge,
  initSpellcheckControllerState,
  normalizeSpellcheckLanguages,
  rendererSpellcheckManager
} from '@/ugram/spellcheck/rendererSpellcheck';

export {
  SPELLCHECK_PREFS_NAMESPACE,
  applyDomSpellcheck,
  filterAndSortSpellcheckLanguages,
  formatSpellcheckLanguageLabel,
  getElectronSpellcheckBridge,
  getPlatformSpellcheckBridge,
  normalizeSpellcheckLanguages,
  rendererSpellcheckManager
};

export default class AppSpellcheckManager extends AppManager {
  constructor(options = {}) {
    super();
    initSpellcheckControllerState(this, {rootScope, ...options});
  }

  after() {
    this.vault = new LocalVault(this.getAccountNumber(), 'spellcheck');
    this.statePromise = undefined;
    this.state = undefined;
    this._hydrateFromPreferences();
    applyDomSpellcheck(this._enabled, this._getDocument());
  }
}

const {constructor: _unused, ...spellcheckDescriptors} = Object.getOwnPropertyDescriptors(SpellcheckController.prototype);
Object.defineProperties(AppSpellcheckManager.prototype, spellcheckDescriptors);

export function createRendererSpellcheckManager(options = {}) {
  return new AppSpellcheckManager({
    rootScope,
    ...options
  });
}
