import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createUnconfirmedAuthorizationsAdapter} from '@/vue/adapters/unconfirmedAuthorizations';
import {createUnconfirmedAuthorizationsSource} from '@stores/unconfirmedAuthorizations';

function authorization(hash, overrides = {}) {
  return {
    hash,
    date: 100,
    device: 'Telegram Desktop',
    location: 'Recife, Brazil',
    ...overrides
  };
}

function createEventSource(initialPromise = Promise.resolve([])) {
  const listeners = new Set();
  const getCurrent = vi.fn(() => initialPromise);
  const subscribe = vi.fn((listener) => listeners.add(listener));
  const source = createUnconfirmedAuthorizationsSource({
    getCurrent,
    subscribe
  });

  return {
    emit(value) {
      listeners.forEach((listener) => listener(value));
    },
    getCurrent,
    subscribe,
    source
  };
}

describe('unconfirmed authorizations source', () => {
  it('loads the initial manager cache once and publishes it', async() => {
    const initial = [authorization(1)];
    const {getCurrent, source, subscribe} = createEventSource(Promise.resolve(initial));
    const listener = vi.fn();

    expect(source.getSnapshot()).toEqual([]);
    source.subscribe(listener);
    await Promise.resolve();

    expect(source.getSnapshot()).toEqual(initial);
    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith(initial);
    expect(getCurrent).toHaveBeenCalledOnce();
    expect(subscribe).toHaveBeenCalledOnce();
  });

  it('keeps event ordering over a stale initial cache response', async() => {
    let resolveInitial;
    const initial = new Promise((resolvePromise) => resolveInitial = resolvePromise);
    const {emit, source} = createEventSource(initial);
    const listener = vi.fn();
    source.subscribe(listener);

    const updated = [authorization(2)];
    emit(updated);
    resolveInitial([authorization(1)]);
    await initial;

    expect(source.getSnapshot()).toEqual(updated);
    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith(updated);
  });

  it('dedupes equivalent snapshots and stops notifying after unsubscribe', () => {
    const {emit, source} = createEventSource();
    const listener = vi.fn();
    const unsubscribe = source.subscribe(listener);
    const current = [authorization(1)];

    emit(current);
    emit([authorization('1')]);
    unsubscribe();
    unsubscribe();
    emit([authorization(2)]);

    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith(current);
  });

  it('binds adapter subscriptions to Vue lifecycle ownership', () => {
    const {emit, source} = createEventSource();
    const adapter = createUnconfirmedAuthorizationsAdapter(source);
    const lifecycle = createAdapterLifecycle();
    const listener = vi.fn();
    adapter.subscribe(listener, lifecycle);

    lifecycle.dispose();
    emit([authorization(1)]);
    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps the store and Vue boundary free of Solid dependencies and session requests', () => {
    const files = [
      'src/stores/unconfirmedAuthorizations.js',
      'src/vue/adapters/unconfirmedAuthorizations.js',
      'src/vue/composables/useUnconfirmedAuthorizations.js'
    ];
    const boundary = files.map((file) => readFileSync(resolve(file), 'utf8')).join('\n');

    expect(boundary).not.toMatch(/solid-js|createSignal|createRoot/);
    expect(boundary).not.toMatch(/getAuthorizations\s*\(/);
  });
});
