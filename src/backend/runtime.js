import {BACKEND_CONTRACT, BACKEND_DOMAINS} from './contract/index';
import {
  getActiveProvider,
  getProviderFeatureSet,
  onProviderChange
} from './registry';

const MODEL_KEY = Symbol('model');
const EVENTS_KEY = Symbol('events');
const CONSTANTS_KEY = Symbol('constants');
const allViews = new Set();
let defaultProviderEnsurer = null;

export function setDefaultProviderEnsurer(fn) {
  defaultProviderEnsurer = fn;
}

function ensureProvider() {
  if(defaultProviderEnsurer) {
    defaultProviderEnsurer();
  }
}

function createBackendView({accountNumber, all = false, ack = false}) {
  const serviceCache = new Map();
  let ackView = null;

  const view = {
    supports(feature) {
      ensureProvider();
      return getProviderFeatureSet(getActiveProvider()).has(feature);
    },
    get providerId() {
      ensureProvider();
      return getActiveProvider().id;
    },
    get model() {
      if(!serviceCache.has(MODEL_KEY)) {
        ensureProvider();
        serviceCache.set(MODEL_KEY, getActiveProvider().model);
      }
      return serviceCache.get(MODEL_KEY);
    },
    get events() {
      if(!serviceCache.has(EVENTS_KEY)) {
        ensureProvider();
        serviceCache.set(EVENTS_KEY, getActiveProvider().events);
      }
      return serviceCache.get(EVENTS_KEY);
    },
    get constants() {
      if(!serviceCache.has(CONSTANTS_KEY)) {
        ensureProvider();
        serviceCache.set(CONSTANTS_KEY, getActiveProvider().constants);
      }
      return serviceCache.get(CONSTANTS_KEY);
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
        ensureProvider();
        const provider = getActiveProvider();
        const featureSet = getProviderFeatureSet(provider);
        const hasAnySupportedFeature = contract.features.some(
          (feature) => feature === 'core' || featureSet.has(feature)
        );
        const rawService = hasAnySupportedFeature
          ? provider.createService(domain, {accountNumber, all, ack})
          : null;
        const service = {};
        for(const method of contract.methodNames) {
          const feature = contract.methods[method].feature;
          if(feature === 'core' || featureSet.has(feature)) {
            service[method] = rawService[method];
          } else {
            service[method] = () => {
              throw new Error(
                `Backend provider "${provider.id}" does not support feature "${feature}" (called ${domain}.${method})`
              );
            };
          }
        }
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

export const backend = createBackendView({accountNumber: undefined, all: false, ack: false});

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

export default backend;
