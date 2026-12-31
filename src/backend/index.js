import {BACKEND_CONTRACT, BACKEND_DOMAINS} from './contract/index';
import {
  getActiveProvider,
  getProvider,
  hasActiveProvider,
  listProviders,
  registerProvider,
  resetProviders,
  setActiveProvider,
  unregisterProvider,
  validateProvider
} from './registry';
import {ensureDefaultProvider} from './composition';
import backend, {setDefaultProviderEnsurer} from './runtime';

setDefaultProviderEnsurer(ensureDefaultProvider);

export {
  BACKEND_CONTRACT,
  BACKEND_DOMAINS,
  backend,
  getActiveProvider,
  getProvider,
  hasActiveProvider,
  listProviders,
  registerProvider,
  resetProviders,
  setActiveProvider,
  unregisterProvider,
  validateProvider
};
export default backend;
