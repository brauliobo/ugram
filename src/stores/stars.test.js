import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {createStarsStore} from './stars';

const deferred = () => {
  let resolve;
  const promise = new Promise((resolvePromise) => resolve = resolvePromise);
  return {promise, resolve};
};

const flushPromises = () => new Promise((resolve) => queueMicrotask(resolve));

const createHarness = () => {
  let balanceListener;
  const getStarsStatus = vi.fn(() => new Promise(() => {}));
  const getStarsStatusTon = vi.fn(() => new Promise(() => {}));
  const unsubscribe = vi.fn();
  const store = createStarsStore({
    formatStarsAmount: (amount) => amount.formatted,
    getStarsStatus,
    getStarsStatusTon,
    subscribe: vi.fn((listener) => {
      balanceListener = listener;
      return unsubscribe;
    })
  });

  return {
    getStarsStatus,
    getStarsStatusTon,
    store,
    unsubscribe,
    dispatch(payload) {
      balanceListener(payload);
    }
  };
};

describe('stars store', () => {
  it('keeps stable callable accessors and lazily uses manager caches once', () => {
    const harness = createHarness();
    const stars = harness.store.useStars();
    const sameStars = harness.store.useStars();
    const ton = harness.store.useStars(true);
    const sameTon = harness.store.useStars(true);

    expect(stars).toBe(sameStars);
    expect(ton).toBe(sameTon);
    expect(stars()).toBeUndefined();
    expect(stars.getSnapshot()).toBeUndefined();
    expect(ton()).toBeUndefined();
    expect(harness.getStarsStatus).toHaveBeenCalledOnce();
    expect(harness.getStarsStatusTon).toHaveBeenCalledOnce();
  });

  it('publishes each balance after fulfilling its reservation atomically', () => {
    const harness = createHarness();
    const stars = harness.store.useStars();
    const ton = harness.store.useStars(true);
    const updates = [];
    stars.subscribe((value) => updates.push(['stars', value]));
    ton.subscribe((value) => updates.push(['ton', value]));
    harness.store.hasTonTransactions.subscribe((value) => updates.push(['transactions', value]));

    harness.store.setReservedStars(8);
    harness.dispatch({balance: 25, fulfilledReservedStars: 3, ton: false});
    harness.dispatch({balance: '40', fulfilledReservedStars: 7, ton: true});

    expect(stars()).toBe(20);
    expect(ton()).toBe('40');
    expect(harness.store.hasTonTransactions()).toBe(true);
    expect(updates).toEqual([
      ['stars', undefined],
      ['stars', 20],
      ['ton', '40'],
      ['transactions', true]
    ]);
  });

  it('keeps newer balance events when initial requests resolve later', async() => {
    const harness = createHarness();
    const starsRequest = deferred();
    const tonRequest = deferred();
    harness.getStarsStatus.mockReturnValue(starsRequest.promise);
    harness.getStarsStatusTon.mockReturnValue(tonRequest.promise);
    const stars = harness.store.useStars();
    const ton = harness.store.useStars(true);

    harness.dispatch({balance: 90, ton: false});
    harness.dispatch({balance: '70', ton: true});
    starsRequest.resolve({balance: {formatted: 10}});
    tonRequest.resolve({balance: {amount: '20'}, history: []});
    await flushPromises();

    expect(stars()).toBe(90);
    expect(ton()).toBe('70');
    expect(harness.store.hasTonTransactions()).toBe(true);
  });

  it('applies cached responses in balance-before-history order', async() => {
    const harness = createHarness();
    harness.getStarsStatus.mockResolvedValue({balance: {formatted: 35}});
    harness.getStarsStatusTon.mockResolvedValue({balance: {amount: '12'}, history: [{}]});
    const updates = [];
    const stars = harness.store.useStars();
    const ton = harness.store.useStars(true);
    stars.subscribe((value) => updates.push(['stars', value]));
    ton.subscribe((value) => updates.push(['ton', value]));
    harness.store.hasTonTransactions.subscribe((value) => updates.push(['transactions', value]));

    await flushPromises();

    expect(updates).toEqual([
      ['stars', 35],
      ['ton', '12'],
      ['transactions', true]
    ]);
  });

  it('prefetches without blocking and stops observing when middleware cleans', async() => {
    const harness = createHarness();
    const request = deferred();
    let cleanup;
    harness.getStarsStatus.mockReturnValue(request.promise);
    const middleware = {onClean: vi.fn((listener) => cleanup = listener)};

    const prefetched = harness.store.prefetchStars(middleware);
    expect(prefetched).toBeInstanceOf(Promise);
    expect(harness.getStarsStatus).toHaveBeenCalledOnce();
    expect(middleware.onClean).toHaveBeenCalledOnce();

    request.resolve({balance: {formatted: 55}});
    await expect(prefetched).resolves.toBe(55);
    expect(() => cleanup()).not.toThrow();
  });

  it('disposes its single event subscription', () => {
    const harness = createHarness();
    harness.store.useStars();
    harness.store.useStars(true);
    harness.store.dispose();

    expect(harness.unsubscribe).toHaveBeenCalledOnce();
  });

  it('has no framework ownership at the neutral boundary', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'src/stores/stars.js'), 'utf8');

    expect(source).toContain('from \'@helpers/observableSnapshot\'');
    expect(source).not.toContain('from \'solid-js\'');
    expect(source).not.toContain('from \'vue\'');
    expect(source).not.toContain('createSignal');
    expect(source).not.toContain('createMemo');
    expect(source).not.toContain('createRoot');
    expect(source).not.toContain('useDynamicCachedValue');
  });
});
