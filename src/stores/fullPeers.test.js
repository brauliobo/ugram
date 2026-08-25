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
    const hook = fs.readFileSync(path.resolve('src/hooks/useFullPeer.js'), 'utf8');
    const consumers = [
      'src/components/chat/chat.js',
      'src/components/chat/topbarGroupCall/controller.js',
      'src/components/chat/topbarLive/container.jsx',
      'src/components/profile/peerProfileController.js'
    ].map((file) => fs.readFileSync(path.resolve(file), 'utf8'));
    const nativePreview = fs.readFileSync(path.resolve('src/components/popups/chatPreviewBackground.js'), 'utf8');
    expect(source).toContain("from '@helpers/observableSnapshot'");
    expect(source).not.toMatch(/solid-js|@helpers\/solid/);
    expect(source).not.toMatch(/await .*getProfile/);
    expect(hook).toContain("from '@helpers/solid/useObservableSnapshot'");
    expect(consumers[0]).toContain("from '@hooks/useFullPeer'");
    expect(consumers[0]).not.toContain("from '@stores/fullPeers'");
    expect(consumers[1]).toContain("from '@stores/fullPeers'");
    expect(consumers[1]).not.toContain("from '@hooks/useFullPeer'");
    expect(consumers[2]).toContain("from '@hooks/useFullPeer'");
    expect(consumers[2]).not.toContain("from '@stores/fullPeers'");
    expect(consumers[3]).toContain("from '@stores/fullPeers'");
    expect(consumers[3]).not.toContain("from '@hooks/useFullPeer'");
    expect(nativePreview).toContain("from '@stores/fullPeers'");
    expect(nativePreview).not.toContain("from '@hooks/useFullPeer'");
    expect(consumers[0]).not.toContain('appProfileManager.getProfileByPeerId');
  });
});
