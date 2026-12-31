import {afterEach, beforeEach} from 'vitest';
import backend, {BACKEND_CONTRACT, getActiveProvider} from '@backend';
import {BACKEND_PROVIDER_CONSTANT_KEYS} from '@backend/constants';
import {getTelegramInvoker, setTelegramInvoker} from '@/backends/telegram/transport';

const activeRestores = [];
let beforeEachWatermark = 0;
const ALLOWED_EVENTS_METHODS = new Set([
  'on',
  'once',
  'addEventListener',
  'removeEventListener',
  'emit',
  'emitLocal'
]);
const ALLOWED_CONSTANT_KEYS = new Set(BACKEND_PROVIDER_CONSTANT_KEYS);

function getAllowedContractMembers(domain) {
  const contract = BACKEND_CONTRACT[domain];
  if(!contract) {
    return null;
  }
  return new Set(contract.methodNames);
}

/**
 * Replaces contract methods on `backend.<domain>` for the current test and
 * restores them automatically in `afterEach` (and returns an explicit
 * `restore()` function).
 *
 * Rejects domains and methods that are not declared in `BACKEND_CONTRACT`.
 * By default, any unmocked backend call throws with the unmocked method name;
 * pass `{allowUnmocked: true}` or `{allowUnmocked: ['methodName', ...]}` only
 * when a test explicitly opts out.
 */
export function mockBackend(domainOverrides = {}, options = {}) {
  const originals = [];
  const previousInvoker = getTelegramInvoker();
  const {allowUnmocked = false} = options;
  const allowedUnmockedSet = Array.isArray(allowUnmocked) ? new Set(allowUnmocked) : null;

  setTelegramInvoker((task) => {
    const managerName = task?.name || 'backend';
    const methodName = task?.method || 'unknown';
    const fullName = `${managerName}.${methodName}`;
    if(allowUnmocked === true || (allowedUnmockedSet && (allowedUnmockedSet.has(methodName) || allowedUnmockedSet.has(fullName)))) {
      return Promise.resolve(undefined);
    }
    throw new Error(
      `mockBackend: unmocked backend call "${fullName}". Mock the contract method in mockBackend(...) or opt out explicitly with allowUnmocked.`
    );
  });

  const rollback = () => {
    for(let i = originals.length - 1; i >= 0; --i) {
      const [svc, key, original] = originals[i];
      if(key === '__constantsDesc__') {
        Object.defineProperty(svc, 'constants', original);
      } else {
        svc[key] = original;
      }
    }
    originals.length = 0;
    setTelegramInvoker(previousInvoker);
  };

  for(const [domain, methods] of Object.entries(domainOverrides)) {
    if(domain === 'events') {
      if(!methods || typeof methods !== 'object') {
        continue;
      }
      const eventsBus = backend.events;
      for(const [method, impl] of Object.entries(methods)) {
        if(!ALLOWED_EVENTS_METHODS.has(method)) {
          rollback();
          throw new Error(`mockBackend: unknown events method "events.${method}"`);
        }
        if(typeof impl === 'function') {
          originals.push([eventsBus, method, eventsBus[method]]);
          eventsBus[method] = impl;
        }
      }
      continue;
    }
    if(domain === 'constants') {
      if(!methods || typeof methods !== 'object') {
        continue;
      }
      const nextConstants = {...backend.constants};
      for(const [key, value] of Object.entries(methods)) {
        if(!ALLOWED_CONSTANT_KEYS.has(key)) {
          rollback();
          throw new Error(`mockBackend: unknown provider constant "constants.${key}"`);
        }
        nextConstants[key] = value;
      }
      const provider = getActiveProvider();
      const prevProviderConstants = provider.constants;
      const origDesc = Object.getOwnPropertyDescriptor(backend, 'constants');
      originals.push([provider, 'constants', prevProviderConstants]);
      provider.constants = Object.freeze(nextConstants);
      if(origDesc?.configurable) {
        originals.push([backend, '__constantsDesc__', origDesc]);
        Object.defineProperty(backend, 'constants', {
          enumerable: true,
          configurable: true,
          get() {
            return provider.constants;
          }
        });
      }
      continue;
    }
    const allowedMembers = getAllowedContractMembers(domain);
    if(!allowedMembers) {
      rollback();
      throw new Error(
        `mockBackend: unknown backend domain "${domain}". Valid domains: ${Object.keys(BACKEND_CONTRACT).join(', ')}`
      );
    }
    if(!methods || typeof methods !== 'object') {
      continue;
    }
    const service = backend[domain];
    for(const [method, impl] of Object.entries(methods)) {
      if(!allowedMembers.has(method)) {
        rollback();
        throw new Error(
          `mockBackend: unknown method "${domain}.${method}" is not in BACKEND_CONTRACT.${domain}`
        );
      }
      if(typeof impl === 'function') {
        originals.push([service, method, service[method]]);
        service[method] = impl;
      }
    }
  }

  const restore = () => {
    rollback();
  };
  activeRestores.push(restore);
  return restore;
}

export function restoreMockBackend() {
  while(activeRestores.length) {
    activeRestores.pop()();
  }
}

beforeEach(() => {
  beforeEachWatermark = activeRestores.length;
});

afterEach(() => {
  while(activeRestores.length > beforeEachWatermark) {
    activeRestores.pop()();
  }
});
