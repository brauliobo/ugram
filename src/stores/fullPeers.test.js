import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test, vi} from 'vitest';
import {createFullPeersStore} from './fullPeers';

const flush = async() => {
  for(let index = 0; index < 4; ++index) await Promise.resolve();
};

function harness() {
  const listeners = new Set();
  const requests = [];
  const store = createFullPeersStore({
    clearInterval,
    clearTimeout,
    getProfile(peerId, overwrite) {
      let resolve;
      const promise = new Promise((done) => resolve = done);
      requests.push({overwrite, peerId, resolve});
      return promise;
    },
    now: Date.now,
    setInterval,
    setTimeout,
    subscribe: (listener) => listeners.add(listener),
    ttl: 1_000
  });
  return {emit: (peerId) => listeners.forEach((listener) => listener(peerId)), requests, store};
}

function readSources(directory) {
  return fs.readdirSync(directory, {withFileTypes: true}).flatMap((entry) => {
    const file = path.resolve(directory, entry.name);
    if(entry.isDirectory()) return readSources(file);
    if(!/\.(?:js|jsx|vue)$/.test(entry.name)) return [];
    return [{path: file, source: fs.readFileSync(file, 'utf8')}];
  });
}

const excludedE2eSources = new Set([
  path.resolve('src/vue/settings/adminRecentActionsE2eHarness.js')
]);

describe('full peers store', () => {
  test('keeps stable callable per-peer accessors and reads without fetching', () => {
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

  test('preserves identity, deduplicates equal data and ignores stale responses', async() => {
    const {emit, requests, store} = harness();
    const accessor = store.getAccessor(1);
    const listener = vi.fn();
    accessor.subscribe(listener);
    requests[0].resolve({_: 'userFull', about: 'initial'});
    await flush();
    const identity = accessor();
    emit(1);
    const firstUpdate = requests.at(-1);
    firstUpdate.resolve({_: 'userFull', about: 'new'});
    await flush();
    expect(accessor()).toBe(identity);
    expect(listener).toHaveBeenCalledTimes(2);
    emit(1);
    requests.at(-1).resolve({_: 'userFull', about: 'new'});
    await flush();
    expect(listener).toHaveBeenCalledTimes(2);
    const stale = store.request(1, false);
    const staleRequest = requests.at(-1);
    emit(1);
    const latestRequest = requests.at(-1);
    expect(latestRequest).not.toBe(staleRequest);
    latestRequest.resolve({_: 'userFull', about: 'latest'});
    await flush();
    staleRequest.resolve({_: 'userFull', about: 'stale'});
    await stale;
    expect(accessor().about).toBe('latest');
  });

  test('applies the latest event before an older initial request and keeps event order', async() => {
    const {emit, requests, store} = harness();
    const accessor = store.getAccessor(1);
    const values = [];
    const unsubscribe = accessor.subscribe((value) => values.push(value.about));
    const initialRequest = requests[0];

    emit(1);
    const eventRequest = requests[1];
    eventRequest.resolve({_: 'userFull', about: 'event'});
    await flush();
    initialRequest.resolve({_: 'userFull', about: 'initial'});
    await flush();

    expect(accessor().about).toBe('event');
    expect(values).toEqual(['event']);
    unsubscribe();
  });

  test('has a framework-neutral, non-blocking source boundary', () => {
    const source = fs.readFileSync(path.resolve('src/stores/fullPeers.js'), 'utf8');
    const productionSources = [
      ...readSources(path.resolve('src/components')),
      ...readSources(path.resolve('src/vue'))
    ].filter(({path: file}) => !file.includes('.test.') && !excludedE2eSources.has(file));
    const consumers = productionSources.filter(({source: file}) => file.includes("from '@stores/fullPeers'"));
    expect(source).toContain("from '@helpers/observableSnapshot'");
    expect(source).not.toMatch(/solid-js|@helpers\/solid/);
    expect(source).not.toMatch(/await .*getProfile/);
    expect(consumers.length).toBeGreaterThan(0);
    expect(consumers.every(({source: file}) => !file.includes("from '@hooks/useFullPeer'"))).toBe(true);
    expect(productionSources.filter(({source: file}) => file.includes("from '@hooks/useFullPeer'")).length).toBe(0);
  });
});
