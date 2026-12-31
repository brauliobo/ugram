import {BACKEND_CONTRACT, BACKEND_DOMAINS} from './contract/index';
import {BACKEND_PROVIDER_CONSTANT_KEYS} from './constants';
import {validateModel} from './model/contract.js';

const providers = new Map();
const changeListeners = new Set();
let activeProviderId = null;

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
  if(!provider.capabilities || typeof provider.capabilities !== 'object') {
    throw new Error(`Backend provider "${provider.id}" must declare a capabilities object`);
  }
  if(typeof provider.createService !== 'function') {
    throw new Error(`Backend provider "${provider.id}" must implement createService(domain, context)`);
  }
  validateModel(provider.model);

  if(!provider.events || typeof provider.events !== 'object') {
    throw new Error(`Backend provider "${provider.id}" must declare an events bus`);
  }
  for(const fnName of ['on', 'addEventListener', 'removeEventListener']) {
    if(typeof provider.events[fnName] !== 'function') {
      throw new Error(`Backend provider "${provider.id}" events bus is missing required method "${fnName}"`);
    }
  }

  if(!provider.constants || typeof provider.constants !== 'object') {
    throw new Error(`Backend provider "${provider.id}" must declare a constants object`);
  }
  const missingConstants = BACKEND_PROVIDER_CONSTANT_KEYS.filter(
    (key) => !Object.prototype.hasOwnProperty.call(provider.constants, key)
  );
  if(missingConstants.length) {
    throw new Error(
      `Backend provider "${provider.id}" constants is missing required key(s): ${missingConstants.join(', ')}`
    );
  }

  const validationContext = Object.freeze({accountNumber: 1, all: false, ack: false});
  const errors = [];

  for(const domain of BACKEND_DOMAINS) {
    const contract = BACKEND_CONTRACT[domain];
    const isRequired = contract.capability === 'core' || Boolean(provider.capabilities[contract.capability]);
    if(!isRequired) {
      continue;
    }

    let service;
    try {
      service = provider.createService(domain, validationContext);
    } catch(err) {
      errors.push(`domain "${domain}" (capability "${contract.capability}") failed to create: ${err?.message || err}`);
      continue;
    }

    if(!service || typeof service !== 'object') {
      errors.push(`domain "${domain}" (capability "${contract.capability}") did not return a service object`);
      continue;
    }

    const missing = [];
    for(const method of contract.methods) {
      if(typeof service[method] !== 'function') {
        missing.push(method);
      }
    }
    if(contract.peeks) {
      for(const peekMethod of contract.peeks) {
        if(typeof service[peekMethod] !== 'function') {
          missing.push(peekMethod);
        }
      }
    }

    if(missing.length) {
      errors.push(
        `domain "${domain}" (capability "${contract.capability}") is missing required method(s): ${missing.join(', ')}`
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
  if(activate || activeProviderId === null) {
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
    const next = providers.keys().next();
    activeProviderId = next.done ? null : next.value;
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
