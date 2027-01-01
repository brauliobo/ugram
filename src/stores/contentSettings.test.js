import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {BACKEND_EVENTS} from '@backend';
import {createContentSettingsStore} from './contentSettings';

const createHarness = (initialState = {}) => {
  const listeners = new Map();
  const state = {
    ...initialState
  };
  let availability = initialState.availability || {};
  const getContentSettings = vi.fn();
  const store = createContentSettingsStore({
    getState: () => state,
    getAvailability: () => availability,
    getContentSettings,
    subscribeToEvent(event, listener) {
      listeners.set(event, listener);
      return () => listeners.delete(event);
    }
  });

  return {
    state,
    store,
    setAvailability(next) {
      availability = next;
    },
    getContentSettings,
    dispatch(event, payload) {
      return listeners.get(event)?.(payload);
    },
    hasListener(event) {
      return listeners.has(event);
    }
  };
};

const deferred = () => {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return {promise, resolve};
};

const flushPromises = () => new Promise((resolve) => queueMicrotask(resolve));

describe('content settings store', () => {
  it('preserves callable accessors and initial app state', () => {
    const harness = createHarness({
      accountContentSettings: {
        value: {
          _: 'account.contentSettings',
          pFlags: {
            sensitive_enabled: true,
            sensitive_can_change: true
          }
        }
      },
      ageVerification: {date: '2026-08-24'},
      availability: {
        ageVerification: true
      }
    });

    expect(harness.store.sensitiveEnabled()).toBe(true);
    expect(harness.store.sensitiveCanChange()).toBe(true);
    expect(harness.store.needAgeVerification()).toBe(true);
    expect(harness.store.ageVerified()).toBe(true);
    expect(harness.store.sensitiveEnabled.getSnapshot()).toBe(true);

    harness.store.dispose();
  });

  it('applies availability before its asynchronous content refresh', async() => {
    const harness = createHarness();
    const nextContentSettings = deferred();
    const updates = [];
    harness.getContentSettings.mockReturnValue(nextContentSettings.promise);
    harness.store.needAgeVerification.subscribe((value) => updates.push(['age-required', value]));
    harness.store.sensitiveCanChange.subscribe((value) => updates.push(['can-change', value]));

    harness.setAvailability({ageVerification: true});
    harness.dispatch(BACKEND_EVENTS.SESSION_CONFIG_UPDATE);

    expect(harness.store.needAgeVerification()).toBe(true);
    expect(harness.store.sensitiveCanChange()).toBe(false);
    expect(updates).toEqual([['age-required', true]]);

    harness.state.ageVerification = {date: '2026-08-24'};
    nextContentSettings.resolve({
      _: 'account.contentSettings',
      pFlags: {
        sensitive_enabled: true,
        sensitive_can_change: true
      }
    });
    await flushPromises();

    expect(harness.store.sensitiveEnabled()).toBe(true);
    expect(harness.store.sensitiveCanChange()).toBe(true);
    expect(harness.store.ageVerified()).toBe(true);
    expect(updates).toEqual([
      ['age-required', true],
      ['can-change', true]
    ]);

    harness.store.dispose();
  });

  it('keeps the newest asynchronous refresh and deduplicates selected values', async() => {
    const harness = createHarness();
    const first = deferred();
    const second = deferred();
    const enabledUpdates = [];
    harness.getContentSettings
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    harness.store.sensitiveEnabled.subscribe((value) => enabledUpdates.push(value));

    const firstRefresh = harness.store.refresh();
    const secondRefresh = harness.store.refresh();
    second.resolve({_: 'account.contentSettings', pFlags: {sensitive_enabled: true}});
    await expect(secondRefresh).resolves.toBe(true);
    first.resolve({_: 'account.contentSettings', pFlags: {sensitive_enabled: false}});
    await expect(firstRefresh).resolves.toBe(false);

    expect(harness.store.sensitiveEnabled()).toBe(true);
    expect(enabledUpdates).toEqual([true]);

    harness.getContentSettings.mockResolvedValue({_: 'account.contentSettings', pFlags: {sensitive_enabled: true}});
    harness.dispatch(BACKEND_EVENTS.SESSION_CONFIG_UPDATE);
    await flushPromises();
    expect(enabledUpdates).toEqual([true]);

    harness.store.dispose();
  });

  it('refreshes after authentication without blocking the event and disposes listeners', async() => {
    const harness = createHarness();
    const refresh = deferred();
    harness.getContentSettings.mockReturnValue(refresh.promise);
    harness.setAvailability({ageVerification: true});

    expect(harness.dispatch(BACKEND_EVENTS.USER_AUTH)).toBeUndefined();
    expect(harness.getContentSettings).toHaveBeenCalledOnce();
    expect(harness.store.sensitiveEnabled()).toBe(false);

    refresh.resolve({_: 'account.contentSettings', pFlags: {sensitive_enabled: true}});
    await flushPromises();
    expect(harness.store.sensitiveEnabled()).toBe(true);
    expect(harness.store.needAgeVerification()).toBe(true);

    harness.store.dispose();
    expect(harness.hasListener(BACKEND_EVENTS.SESSION_CONFIG_UPDATE)).toBe(false);
    expect(harness.hasListener(BACKEND_EVENTS.USER_AUTH)).toBe(false);
  });

  it('has no Solid or Vue ownership at the neutral boundary', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'src/stores/contentSettings.js'), 'utf8');

    expect(source).toContain('from \'@helpers/observableSnapshot\'');
    expect(source).not.toContain('from \'solid-js\'');
    expect(source).not.toContain('from \'vue\'');
    expect(source).not.toContain('createEffect');
    expect(source).not.toContain('createMemo');
    expect(source).not.toContain('createRoot');
  });
});
