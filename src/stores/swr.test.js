import {describe, expect, test, vi} from 'vitest';
import {createSwrStore, defineSwrQuery, getDefinedSwrQueries, unregisterSwrQuery} from './swr';

const flush = async() => {
  for(let index = 0; index < 4; ++index) await Promise.resolve();
};

function harness() {
  const listeners = new Set();
  const requests = [];
  const store = createSwrStore({
    clearInterval,
    clearTimeout,
    get(peerId, {fresh}) {
      let resolve;
      const promise = new Promise((done) => resolve = done);
      requests.push({fresh, peerId, resolve});
      return promise;
    },
    key: (peerId) => peerId,
    now: Date.now,
    setInterval,
    setTimeout,
    subscribe: (listener) => listeners.add(listener),
    ttl: 1_000
  });
  return {emit: (peerId) => listeners.forEach((listener) => listener(peerId)), requests, store};
}

describe('createSwrStore', () => {
  test('keeps stable accessors and reads without fetching', () => {
    const {requests, store} = harness();
    const accessor = store.getAccessor(1);
    expect(accessor).toBe(store.getAccessor(1));
    expect(accessor()).toBeUndefined();
    expect(store.getCached(1)).toBeUndefined();
    expect(requests).toHaveLength(0);
  });

  test('fetches lazily, deduplicates and stops polling after cleanup', async() => {
    vi.useFakeTimers();
    const {requests, store} = harness();
    const accessor = store.getAccessor(1);
    const first = accessor.subscribe(vi.fn());
    const second = accessor.subscribe(vi.fn());
    expect(requests).toHaveLength(1);
    requests[0].resolve({_: 'userFull'});
    await flush();
    vi.advanceTimersByTime(1_000);
    expect(requests).toHaveLength(2);
    first();
    second();
    vi.advanceTimersByTime(2_000);
    expect(requests).toHaveLength(2);
    vi.useRealTimers();
  });

  test('preserves identity, ignores stale responses and applies events first', async() => {
    const {emit, requests, store} = harness();
    const accessor = store.getAccessor(1);
    const listener = vi.fn();
    accessor.subscribe(listener);
    requests[0].resolve({_: 'userFull', about: 'initial'});
    await flush();
    const identity = accessor();
    emit(1);
    requests.at(-1).resolve({_: 'userFull', about: 'new'});
    await flush();
    expect(accessor()).toBe(identity);
    expect(accessor().about).toBe('new');
    expect(listener).toHaveBeenCalledTimes(2);
    emit(1);
    requests.at(-1).resolve({_: 'userFull', about: 'new'});
    await flush();
    expect(listener).toHaveBeenCalledTimes(2);
    const stale = store.request(1, false);
    const staleRequest = requests.at(-1);
    emit(1);
    const latestRequest = requests.at(-1);
    latestRequest.resolve({_: 'userFull', about: 'latest'});
    await flush();
    staleRequest.resolve({_: 'userFull', about: 'stale'});
    await stale;
    expect(accessor().about).toBe('latest');
  });

  test('applies a synchronous cached get without a loading gap', () => {
    const store = createSwrStore({
      get: () => ({_: 'userFull', about: 'cached'}),
      now: Date.now,
      subscribe: () => {},
      ttl: 1_000
    });
    const accessor = store.getAccessor(1);
    accessor.subscribe(vi.fn());
    expect(accessor().about).toBe('cached');
  });

  test('exposes request() on accessors delegating to store.request', async() => {
    const {requests, store} = harness();
    const accessor = store.getAccessor(42);
    expect(typeof accessor.request).toBe('function');
    const pending = accessor.request(true);
    expect(requests).toHaveLength(1);
    expect(requests[0].peerId).toBe(42);
    expect(requests[0].fresh).toBe(true);
    requests[0].resolve({_: 'userFull', about: 'via-accessor'});
    const value = await pending;
    expect(value).toEqual({_: 'userFull', about: 'via-accessor'});
    expect(accessor()).toEqual({_: 'userFull', about: 'via-accessor'});
  });
});

describe('defineSwrQuery', () => {
  test('registers a named query once', () => {
    unregisterSwrQuery('test.query');
    const store = defineSwrQuery({
      get: () => 1,
      name: 'test.query',
      subscribe: () => {},
      ttl: 10
    });
    expect(getDefinedSwrQueries().some(({name}) => name === 'test.query')).toBe(true);
    expect(getDefinedSwrQueries().find(({name}) => name === 'test.query').store).toBe(store);
    expect(() => defineSwrQuery({get: () => 1, name: 'test.query', subscribe: () => {}})).toThrow('duplicate SWR query');
    unregisterSwrQuery('test.query');
  });
});
