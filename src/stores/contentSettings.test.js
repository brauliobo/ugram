import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {createContentSettingsStore} from './contentSettings';

const createHarness = (initialState = {}) => {
  const listeners = new Map();
  const state = {
    appConfig: {},
    ...initialState
  };
  const applyRestrictionReasons = vi.fn();
  const getContentSettings = vi.fn();
  const store = createContentSettingsStore({
    getState: () => state,
    getContentSettings,
    applyRestrictionReasons,
    subscribeToEvent(event, listener) {
      listeners.set(event, listener);
      return () => listeners.delete(event);
    }
  });

  return {
    state,
    store,
    getContentSettings,
    applyRestrictionReasons,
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
          pFlags: {
            sensitive_enabled: true,
            sensitive_can_change: true
          }
        }
      },
      ageVerification: {date: '2026-08-24'},
      appConfig: {
        ignore_restriction_reasons: ['sensitive'],
        need_age_video_verification: true
      }
    });

    expect(harness.store.sensitiveEnabled()).toBe(true);
    expect(harness.store.sensitiveCanChange()).toBe(true);
    expect(harness.store.needAgeVerification()).toBe(true);
    expect(harness.store.ageVerified()).toBe(true);
    expect(harness.store.ignoreRestrictionReasons()).toEqual(['sensitive']);
    expect(harness.store.sensitiveEnabled.getSnapshot()).toBe(true);
    expect(harness.applyRestrictionReasons).toHaveBeenCalledOnce();
    expect(harness.applyRestrictionReasons).toHaveBeenCalledWith(['sensitive']);

    harness.store.dispose();
  });

  it('applies app config before its asynchronous content refresh', async() => {
    const harness = createHarness();
    const nextContentSettings = deferred();
    const updates = [];
    harness.getContentSettings.mockReturnValue(nextContentSettings.promise);
    harness.store.needAgeVerification.subscribe((value) => updates.push(['age-required', value]));
    harness.store.sensitiveCanChange.subscribe((value) => updates.push(['can-change', value]));

    harness.dispatch('app_config', {
      ignore_restriction_reasons: ['copyright'],
      need_age_video_verification: true
    });

    expect(harness.store.needAgeVerification()).toBe(true);
    expect(harness.store.sensitiveCanChange()).toBe(false);
    expect(harness.applyRestrictionReasons).toHaveBeenLastCalledWith(['copyright']);
    expect(updates).toEqual([['age-required', true]]);

    harness.state.ageVerification = {date: '2026-08-24'};
    nextContentSettings.resolve({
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
    second.resolve({pFlags: {sensitive_enabled: true}});
    await expect(secondRefresh).resolves.toBe(true);
    first.resolve({pFlags: {sensitive_enabled: false}});
    await expect(firstRefresh).resolves.toBe(false);

    expect(harness.store.sensitiveEnabled()).toBe(true);
    expect(enabledUpdates).toEqual([true]);

    harness.getContentSettings.mockResolvedValue({pFlags: {sensitive_enabled: true}});
    harness.dispatch('app_config', {});
    await flushPromises();
    expect(enabledUpdates).toEqual([true]);

    harness.store.dispose();
  });

  it('refreshes after authentication without blocking the event and disposes listeners', async() => {
    const harness = createHarness();
    const refresh = deferred();
    harness.getContentSettings.mockReturnValue(refresh.promise);
    harness.state.appConfig = {need_age_video_verification: true};

    expect(harness.dispatch('user_auth')).toBeUndefined();
    expect(harness.getContentSettings).toHaveBeenCalledOnce();
    expect(harness.store.sensitiveEnabled()).toBe(false);

    refresh.resolve({pFlags: {sensitive_enabled: true}});
    await flushPromises();
    expect(harness.store.sensitiveEnabled()).toBe(true);
    expect(harness.store.needAgeVerification()).toBe(true);

    harness.store.dispose();
    expect(harness.hasListener('app_config')).toBe(false);
    expect(harness.hasListener('user_auth')).toBe(false);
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
