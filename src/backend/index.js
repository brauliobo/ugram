import {BACKEND_CONTRACT, BACKEND_DOMAINS, BACKEND_FEATURES} from './contract/index';
import {BACKEND_EVENTS, BACKEND_EVENT_NAMES, BACKEND_EVENT_PAYLOADS} from './contract/events';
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
  BACKEND_EVENTS,
  BACKEND_EVENT_NAMES,
  BACKEND_EVENT_PAYLOADS,
  BACKEND_FEATURES,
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
