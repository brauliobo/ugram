import {afterEach, beforeEach} from 'vitest';
import backend from '@backend';
import {getTelegramInvoker, setTelegramInvoker} from '@/backends/telegram/transport';

const activeRestores = [];
let beforeEachWatermark = 0;

/**
 * Replaces methods on `backend.<domain>` for the current test and restores them
 * automatically in `afterEach` (and returns an explicit `restore()` function).
 * While active, unmocked backend methods resolve to `undefined` instead of
 * hanging on a non-existent MTProto worker in jsdom.
 */
export function mockBackend(domainOverrides = {}) {
  const originals = [];
  const previousInvoker = getTelegramInvoker();
  setTelegramInvoker(() => Promise.resolve(undefined));
  for(const [domain, methods] of Object.entries(domainOverrides)) {
    if(!methods || typeof methods !== 'object') continue;
    const service = backend[domain];
    if(!service) continue;
    for(const [method, impl] of Object.entries(methods)) {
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
