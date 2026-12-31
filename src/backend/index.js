import {BACKEND_CONTRACT, BACKEND_DOMAINS, BACKEND_FEATURES} from './contract/index';
import {BACKEND_EVENTS, BACKEND_EVENT_NAMES, BACKEND_EVENT_PAYLOADS} from './contract/events';
import {createAccountRef, isAccountRef} from './accountRef';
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
import backend from './runtime';

export {
  BACKEND_CONTRACT,
  BACKEND_DOMAINS,
  BACKEND_EVENTS,
  BACKEND_EVENT_NAMES,
  BACKEND_EVENT_PAYLOADS,
  BACKEND_FEATURES,
  backend,
  createAccountRef,
  getActiveProvider,
  getProvider,
  hasActiveProvider,
  isAccountRef,
  listProviders,
  registerProvider,
  resetProviders,
  setActiveProvider,
  unregisterProvider,
  validateProvider
};
export default backend;
