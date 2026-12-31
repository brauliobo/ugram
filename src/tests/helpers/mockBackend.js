import {afterEach, beforeEach} from 'vitest';
import backend, {BACKEND_CONTRACT} from '@backend';
import {getTelegramInvoker, setTelegramInvoker} from '@/backends/telegram/transport';

const activeRestores = [];
let beforeEachWatermark = 0;

function getAllowedContractMembers(domain) {
  const contract = BACKEND_CONTRACT[domain];
  if(!contract) {
    return null;
  }
  const allowed = new Set(contract.methods || []);
  if(contract.peeks) {
    for(const peek of contract.peeks) {
      allowed.add(peek);
    }
  }
  return allowed;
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

  for(const [domain, methods] of Object.entries(domainOverrides)) {
    const allowedMembers = getAllowedContractMembers(domain);
    if(!allowedMembers) {
      setTelegramInvoker(previousInvoker);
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
        for(let i = originals.length - 1; i >= 0; --i) {
          const [svc, key, original] = originals[i];
          svc[key] = original;
        }
        setTelegramInvoker(previousInvoker);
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
    for(let i = originals.length - 1; i >= 0; --i) {
      const [service, method, original] = originals[i];
      service[method] = original;
    }
    originals.length = 0;
    setTelegramInvoker(previousInvoker);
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
