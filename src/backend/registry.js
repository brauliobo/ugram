import {BACKEND_CONTRACT, BACKEND_DOMAINS} from './contract/index';
import {BACKEND_PROVIDER_CONSTANT_FEATURES} from './constants';
import {validateModel} from './model/contract.js';

const providers = new Map();
const providerFeatureSets = new WeakMap();
const changeListeners = new Set();
let activeProviderId = null;

export function normalizeProviderFeatures(features, providerId = 'unknown') {
  if(!features || typeof features !== 'object') {
    throw new Error(`Backend provider "${providerId}" must declare a features list or map`);
  }
  const set = new Set();
  if(Array.isArray(features) || features instanceof Set) {
    for(const item of features) {
      if(typeof item === 'string' && item.trim()) {
        set.add(item);
      }
    }
  } else {
    for(const [key, enabled] of Object.entries(features)) {
      if(enabled) {
        set.add(key);
      }
    }
  }
  if(!set.has('core')) {
    throw new Error(`Backend provider "${providerId}" must declare the "core" feature`);
  }
  return set;
}

export function getProviderFeatureSet(provider) {
  let set = providerFeatureSets.get(provider);
  if(!set) {
    set = normalizeProviderFeatures(provider.features, provider.id);
    providerFeatureSets.set(provider, set);
  }
  return set;
}

function notifyProviderChange() {
  for(const listener of changeListeners) {
    listener();
  }
}

export function validateProvider(provider) {
  if(!provider || typeof provider !== 'object') {
    throw new Error('Backend provider must be an object');
  }
  if(typeof provider.id !== 'string' || !provider.id.trim()) {
    throw new Error('Backend provider must declare a non-empty string id');
  }
  const featureSet = normalizeProviderFeatures(provider.features, provider.id);
  providerFeatureSets.set(provider, featureSet);
  if(typeof provider.createService !== 'function') {
    throw new Error(`Backend provider "${provider.id}" must implement createService(domain, context)`);
  }
  validateModel(provider.model, featureSet);

  if(!provider.events || typeof provider.events !== 'object' || typeof provider.events.on !== 'function') {
    throw new Error(`Backend provider "${provider.id}" must declare an events bus with on(name, listener)`);
  }

  const requiredConstants = Object.entries(BACKEND_PROVIDER_CONSTANT_FEATURES)
    .filter(([, feature]) => feature === 'core' || featureSet.has(feature))
    .map(([key]) => key);
  if(requiredConstants.length) {
    if(!provider.constants || typeof provider.constants !== 'object') {
      throw new Error(`Backend provider "${provider.id}" must declare a constants object`);
    }
    const missingConstants = requiredConstants.filter(
      (key) => !Object.prototype.hasOwnProperty.call(provider.constants, key)
    );
    if(missingConstants.length) {
      throw new Error(
        `Backend provider "${provider.id}" constants is missing required key(s): ${missingConstants.join(', ')}`
      );
    }
  }

  const validationContext = Object.freeze({accountNumber: 1, all: false, ack: false});
  const errors = [];

  for(const domain of BACKEND_DOMAINS) {
    const contract = BACKEND_CONTRACT[domain];
    const requiredMethods = contract.methodNames.filter((method) => {
      const feature = contract.methods[method].feature;
      return feature === 'core' || featureSet.has(feature);
    });
    if(!requiredMethods.length) {
      continue;
    }

    let service;
    try {
      service = provider.createService(domain, validationContext);
    } catch(err) {
      errors.push(`domain "${domain}" failed to create: ${err?.message || err}`);
      continue;
    }

    if(!service || typeof service !== 'object') {
      errors.push(`domain "${domain}" did not return a service object`);
      continue;
    }

    for(const [method, implementation] of Object.entries(service)) {
      if(typeof implementation !== 'function') continue;
      const feature = contract.methods[method]?.feature;
      if(!feature) {
        errors.push(`domain "${domain}" implements undeclared method "${method}"`);
      } else if(!featureSet.has(feature)) {
        errors.push(`domain "${domain}" implements "${method}" without declaring feature "${feature}"`);
      }
    }

    const missing = [];
    for(const method of requiredMethods) {
      if(typeof service[method] !== 'function') {
        const feature = contract.methods[method].feature;
        missing.push(`${method} (feature "${feature}")`);
      }
    }

    if(missing.length) {
      errors.push(
        `domain "${domain}" is missing required method(s): ${missing.join(', ')}`
      );
    }
  }

  if(errors.length) {
    throw new Error(
      `Backend provider "${provider.id}" failed contract validation:\n- ${errors.join('\n- ')}`
    );
  }
}

export function registerProvider(provider, {activate = false} = {}) {
  validateProvider(provider);
  providers.set(provider.id, provider);
  if(activate) {
    activeProviderId = provider.id;
    notifyProviderChange();
  }
  return provider;
}

export function setActiveProvider(id) {
  if(!providers.has(id)) {
    throw new Error(`Backend provider "${id}" is not registered`);
  }
  if(activeProviderId !== id) {
    activeProviderId = id;
    notifyProviderChange();
  }
  return providers.get(id);
}

export function getActiveProvider() {
  if(!activeProviderId || !providers.has(activeProviderId)) {
    throw new Error('No active backend provider registered');
  }
  return providers.get(activeProviderId);
}

export function hasActiveProvider() {
  return Boolean(activeProviderId && providers.has(activeProviderId));
}

export function getProvider(id) {
  return providers.get(id);
}

export function listProviders() {
  return [...providers.keys()];
}

export function unregisterProvider(id) {
  const removed = providers.delete(id);
  if(activeProviderId === id) {
    activeProviderId = null;
    notifyProviderChange();
  }
  return removed;
}

export function resetProviders() {
  providers.clear();
  activeProviderId = null;
  notifyProviderChange();
}

export function onProviderChange(listener) {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}
