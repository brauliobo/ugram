import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {createPromoStore} from './promo';

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return {promise, reject, resolve};
};

const flushPromises = () => new Promise((resolve) => queueMicrotask(resolve));

const createHarness = () => {
  let listener;
  const getPromoData = vi.fn();
  const subscribe = vi.fn((nextListener) => listener = nextListener);
  const store = createPromoStore({getPromoData, subscribe});

  return {
    getPromoData,
    store,
    dispatch(data) {
      listener(data);
    }
  };
};

describe('promo store', () => {
  it('starts lazily once and preserves stable callable accessors', () => {
    const harness = createHarness();
    harness.getPromoData.mockReturnValue(new Promise(() => {}));

    const first = harness.store.usePendingSuggestions();
    const second = harness.store.usePendingSuggestions();
    const dismissed = harness.store.useDismissedSuggestions();
    const loaded = harness.store.usePromoDataLoaded();

    expect(first).toBe(second);
    expect(first()).toEqual(new Set());
    expect(first.getSnapshot()).toEqual(new Set());
    expect(dismissed()).toEqual(new Set());
    expect(loaded()).toBe(false);
    expect(harness.getPromoData).toHaveBeenCalledOnce();
  });

  it('publishes cached promo data in field order and deduplicates equivalent updates', async() => {
    const harness = createHarness();
    harness.getPromoData.mockResolvedValue({
      pendingSuggestions: ['pending'],
      dismissedSuggestions: ['dismissed']
    });
    const updates = [];
    const pending = harness.store.usePendingSuggestions();
    const dismissed = harness.store.useDismissedSuggestions();
    const loaded = harness.store.usePromoDataLoaded();
    pending.subscribe((value) => updates.push(['pending', [...value]]));
    dismissed.subscribe((value) => updates.push(['dismissed', [...value]]));
    loaded.subscribe((value) => updates.push(['loaded', value]));

    await flushPromises();
    expect(updates).toEqual([
      ['pending', ['pending']],
      ['dismissed', ['dismissed']],
      ['loaded', true]
    ]);

    harness.dispatch({
      pendingSuggestions: ['pending'],
      dismissedSuggestions: ['dismissed']
    });
    expect(updates).toHaveLength(3);
  });

  it('keeps a newer rootScope event when the initial request resolves later', async() => {
    const harness = createHarness();
    const request = deferred();
    harness.getPromoData.mockReturnValue(request.promise);
    const pending = harness.store.usePendingSuggestions();

    harness.dispatch({
      pendingSuggestions: ['event'],
      dismissedSuggestions: []
    });
    request.resolve({
      pendingSuggestions: ['stale-request'],
      dismissedSuggestions: []
    });
    await flushPromises();

    expect(pending()).toEqual(new Set(['event']));
  });

  it('leaves the initial state unloaded when the background request fails', async() => {
    const harness = createHarness();
    const request = deferred();
    harness.getPromoData.mockReturnValue(request.promise);
    const loaded = harness.store.usePromoDataLoaded();

    request.reject(new Error('temporary failure'));
    await flushPromises();

    expect(loaded()).toBe(false);
  });

  it('keeps the store framework neutral across legacy and native callers', () => {
    const storeSource = fs.readFileSync(path.join(process.cwd(), 'src/stores/promo.js'), 'utf8');
    const callerPaths = [
      'src/components/sidebarLeft/passkeySetupSuggestion.jsx',
      'src/components/sidebarLeft/emailSetupSuggestion.js',
      'src/components/sidebarLeft/birthdaySuggestionsController.js'
    ];

    expect(storeSource).toContain('from \'@helpers/observableSnapshot\'');
    expect(storeSource).not.toContain('from \'solid-js\'');
    expect(storeSource).not.toContain('from \'solid-js/store\'');
    expect(storeSource).not.toContain('from \'vue\'');
    callerPaths.forEach((callerPath) => {
      const caller = fs.readFileSync(path.join(process.cwd(), callerPath), 'utf8');
      expect(caller).toMatch(/from '@(?:hooks\/usePromo|stores\/promo)'/);
      if(callerPath.endsWith('birthdaySuggestionsController.js')) {
        expect(caller).not.toContain('from \'solid-js\'');
      }
    });
  });
});
