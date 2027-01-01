import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it, vi} from 'vitest';
import {createAppStateSource} from '@stores/appStateSource';

describe('app state source', () => {
  it('preserves state and nested identities across key and batched updates', () => {
    const source = createAppStateSource({persist: vi.fn()});
    const state = source.getSnapshot();
    const changes = [];
    source.subscribe((next, change) => changes.push({change, next}));

    source.setSilent({
      appConfig: {freeze_since_date: 1},
      authState: {_: 'authStateSignedOut'},
      settings: {passcode: {enabled: false}}
    });
    const settings = state.settings;
    source.setSilent('settings', 'passcode', 'enabled', true);

    expect(source.getSnapshot()).toBe(state);
    expect(state.settings).toBe(settings);
    expect(state.settings.passcode.enabled).toBe(true);
    expect(changes).toHaveLength(2);
    expect(changes[0].change.keys).toEqual(['appConfig', 'authState', 'settings']);
    expect(changes[1].change.paths).toEqual([['settings', 'passcode', 'enabled']]);
    expect(changes.every(({next}) => next === state)).toBe(true);
  });

  it('skips notifications on no-op keyed and root writes', () => {
    const source = createAppStateSource({persist: vi.fn()});
    source.setSilent({feature: {enabled: true}, list: [1, 2]});
    const listener = vi.fn();
    source.subscribe(listener);

    source.setSilent('feature', 'enabled', true);
    source.setSilent('feature', {enabled: true});
    source.setSilent('list', [1, 2]);
    source.setSilent({feature: {enabled: true}, list: [1, 2]});
    expect(listener).not.toHaveBeenCalled();

    source.setSilent('feature', 'enabled', false);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('publishes updates before persistence and preserves the top-level persistence API', async() => {
    const order = [];
    const persist = vi.fn((key, value) => {
      order.push(['persist', key, value.enabled]);
      return Promise.resolve('saved');
    });
    const source = createAppStateSource({persist});
    source.setSilent('feature', {enabled: false});
    source.subscribe((state) => order.push(['notify', state.feature.enabled]));

    await expect(source.set('feature', 'enabled', true)).resolves.toBe('saved');
    expect(order).toEqual([
      ['notify', true],
      ['persist', 'feature', true]
    ]);
    expect(persist).toHaveBeenCalledWith('feature', source.getSnapshot().feature);
  });

  it('keeps neutral ownership free of Solid compatibility bridges', () => {
    const source = readFileSync('src/stores/appStateSource.js', 'utf8');
    const facade = readFileSync('src/stores/appState.js', 'utf8');

    expect(source).not.toContain("from 'solid-js'");
    expect(source).not.toContain("from 'solid-js/store'");
    expect(source).toContain("from '@helpers/observableSnapshot'");
    expect(facade).not.toContain("from 'solid-js'");
    expect(facade).not.toContain('@helpers/solid/useAppState');
    expect(existsSync('src/helpers/solid/useAppState.js')).toBe(false);
  });
});
