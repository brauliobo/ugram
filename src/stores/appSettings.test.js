import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createAppSettingsSource} from '@stores/appSettings';

function readSources(directory) {
  return readdirSync(directory, {withFileTypes: true}).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if(entry.isDirectory()) {
      return readSources(path);
    }
    if(!/\.(?:js|jsx|vue)$/.test(entry.name)) {
      return [];
    }
    return [{path, source: readFileSync(path, 'utf8')}];
  });
}

const excludedVueE2eSources = new Set([
  resolve('src/vue/sidebar/lockButtonE2eHarness.js')
]);

describe('framework-neutral app settings source', () => {
  it('preserves root and unaffected nested identity across keyed writes', async() => {
    const persisted = [];
    const source = createAppSettingsSource((key, value) => {
      persisted.push({key, snapshot: structuredClone(source.get()), value});
      return Promise.resolve(value);
    });
    source.setSilent({notifications: {desktop: true}, theme: {name: 'day'}});
    const root = source.get();
    const theme = root.theme;

    await source.set('notifications', 'desktop', false);

    expect(source.get()).toBe(root);
    expect(source.get().theme).toBe(theme);
    expect(source.get().notifications.desktop).toBe(false);
    expect(persisted).toEqual([{
      key: 'settings\u0001notifications\u0001desktop',
      snapshot: {notifications: {desktop: false}, theme: {name: 'day'}},
      value: false
    }]);
  });

  it('supports updater functions, nested creation, getters, and replacement identity', () => {
    const source = createAppSettingsSource(() => Promise.resolve());
    source.setSilent({instantView: {scale: 1}, notifications: {desktop: true}});
    const notifications = source.get().notifications;

    source.setSilent('instantView', 'scale', (scale) => scale + 0.25);
    source.setSilent('callDevices', 'cameraId', 'camera-2');
    source.setSilent('notifications', {desktop: false});

    expect(source.getAtPath('instantView', 'scale')).toBe(1.25);
    expect(source.get().callDevices).toEqual({cameraId: 'camera-2'});
    expect(source.get().notifications).not.toBe(notifications);
  });

  it('merges silent auth hydration without persistence and publishes ordered updates', async() => {
    const persist = vi.fn(() => Promise.resolve());
    const source = createAppSettingsSource(persist);
    const updates = [];
    const unsubscribe = source.subscribe(({keys, value}) => updates.push({keys, value}));

    source.setSilent({theme: 'day', account: 1});
    source.setSilent({theme: 'night', account: 2});
    await source.set('notifications', 'desktop', true);
    unsubscribe();
    unsubscribe();
    source.setSilent('theme', 'tinted');

    expect(source.get()).toEqual({
      account: 2,
      notifications: {desktop: true},
      theme: 'tinted'
    });
    expect(persist).toHaveBeenCalledOnce();
    expect(updates.map(({keys}) => keys)).toEqual([[], [], ['notifications', 'desktop']]);
  });

  it('persists the complete stable root for root-level setter calls', async() => {
    const persist = vi.fn(() => Promise.resolve());
    const source = createAppSettingsSource(persist);
    const root = source.get();

    await source.set({theme: 'day', timeFormat: 'h24'});

    expect(source.get()).toBe(root);
    expect(persist).toHaveBeenCalledWith('settings', root);
  });

  it('skips publishing notifications on no-op writes and external echoes', () => {
    const source = createAppSettingsSource(() => Promise.resolve(), {userPreferences: null});
    const listener = vi.fn();
    source.setSilent({notifications: {desktop: true}, theme: 'day'});
    source.subscribe(listener);

    source.setSilent('theme', 'day');
    source.setSilent('notifications', {desktop: true});
    source.setSilent({theme: 'day'});
    source.applyExternalUpdate(['theme'], 'day');
    source.hydrateExternal({notifications: {desktop: true}, theme: 'day'});
    expect(listener).not.toHaveBeenCalled();

    source.setSilent('theme', 'night');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps the neutral source free of framework ownership and the Vue boundary free of Solid', () => {
    const storeSource = readFileSync(resolve('src/stores/appSettings.js'), 'utf8');
    const vueSources = readSources(resolve('src/vue'))
      .filter(({path}) => !path.includes('.test.') && !excludedVueE2eSources.has(path));
    const vueComponents = readSources(resolve('src/components'))
      .filter(({path}) => path.endsWith('.vue'));

    expect(storeSource).not.toMatch(/solid-js|createStore|createSignal|createRoot|unwrap\s*\(/);
    expect(existsSync(resolve('src/helpers/solid/appSettings.js'))).toBe(false);
    expect(vueSources.filter(({source}) => /solid-js|@helpers\/solid\/appSettings/.test(source))).toEqual([]);
    expect(vueComponents.filter(({source}) => /solid-js|@helpers\/solid\/appSettings/.test(source))).toEqual([]);
  });
});
