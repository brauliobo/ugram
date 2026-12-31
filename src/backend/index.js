import {BACKEND_CONTRACT, BACKEND_DOMAINS} from './contract/index';
import {
  getActiveProvider,
  getProvider,
  hasActiveProvider,
  listProviders,
  onProviderChange,
  registerProvider,
  resetProviders,
  setActiveProvider,
  unregisterProvider,
  validateProvider
} from './registry';
import {ensureDefaultProvider} from './composition';

const allViews = new Set();

function createBackendView({accountNumber, all = false, ack = false}) {
  const serviceCache = new Map();
  let ackView = null;

  const view = {
    get capabilities() {
      ensureDefaultProvider();
      return getActiveProvider().capabilities;
    },
    hasCapability(capability) {
      ensureDefaultProvider();
      return Boolean(getActiveProvider().capabilities[capability]);
    },
    get providerId() {
      ensureDefaultProvider();
      return getActiveProvider().id;
    }
  };

  for(const domain of BACKEND_DOMAINS) {
    const contract = BACKEND_CONTRACT[domain];
    Object.defineProperty(view, domain, {
      enumerable: true,
      configurable: true,
      get() {
        if(serviceCache.has(domain)) {
          return serviceCache.get(domain);
        }
        ensureDefaultProvider();
        const provider = getActiveProvider();
        if(contract.capability !== 'core' && !provider.capabilities[contract.capability]) {
          throw new Error(
            `Backend provider "${provider.id}" does not support capability "${contract.capability}" (domain "${domain}")`
          );
        }
        const service = provider.createService(domain, {accountNumber, all, ack});
        serviceCache.set(domain, service);
        return service;
      }
    });
  }

  if(!ack) {
    Object.defineProperty(view, 'acknowledged', {
      enumerable: true,
      configurable: true,
      get() {
        if(!ackView) {
          ackView = createBackendView({accountNumber, all, ack: true});
        }
        return ackView;
      }
    });
  }

  allViews.add(serviceCache);
  return view;
}

const accountViews = new Map();
let allAccountsView = null;

const backend = createBackendView({accountNumber: undefined, all: false, ack: false});

Object.defineProperty(backend, 'forAccount', {
  enumerable: true,
  configurable: true,
  value(accountNumber) {
    if(accountNumber === undefined) {
      return backend.all;
    }
    if(!accountViews.has(accountNumber)) {
      accountViews.set(accountNumber, createBackendView({accountNumber, all: false, ack: false}));
    }
    return accountViews.get(accountNumber);
  }
});

Object.defineProperty(backend, 'all', {
  enumerable: true,
  configurable: true,
  get() {
    if(!allAccountsView) {
      allAccountsView = createBackendView({accountNumber: undefined, all: true, ack: false});
    }
    return allAccountsView;
  }
});

onProviderChange(() => {
  for(const cache of allViews) {
    cache.clear();
  }
});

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
