import {readFileSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createAppSettingsContract, createAppSettingsSnapshot} from '@lib/appSettingsContract';
import {BACKEND_EVENTS} from '@backend';

function createEventSource() {
  const listeners = new Map();
  return {
    source: {
      addEventListener(name, listener) {
        const namedListeners = listeners.get(name) || new Set();
        namedListeners.add(listener);
        listeners.set(name, namedListeners);
      },
      removeEventListener(name, listener) {
        listeners.get(name)?.delete(listener);
      }
    },
    emit(name, payload) {
      listeners.get(name)?.forEach((listener) => listener(payload));
    },
    listenerCount(name) {
      return listeners.get(name)?.size || 0;
    }
  };
}

function readVueSources(directory = resolve('src/vue')) {
  return readdirSync(directory, {withFileTypes: true}).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if(entry.isDirectory()) return readVueSources(path);
    if(!/\.(?:js|vue)$/.test(entry.name)) return [];
    return [{path, source: readFileSync(path, 'utf8')}];
  });
}

describe('framework-neutral app settings contract', () => {
  it('returns detached initial snapshots and delegates synchronous writes to the sole source', () => {
    const settings = {notifications: {desktop: true}, theme: 'day'};
    const source = {get: () => settings, set: vi.fn()};
    const contract = createAppSettingsContract(source, createEventSource().source);
    const snapshot = contract.getSnapshot();

    expect(snapshot).toEqual(settings);
    expect(snapshot).not.toBe(settings);
    expect(snapshot.notifications).not.toBe(settings.notifications);
    expect(createAppSettingsSnapshot(settings)).toEqual(settings);
    contract.setPath(['theme'], 'night');
    expect(source.set).toHaveBeenCalledWith('theme', 'night');
  });

  it('publishes detached updates and unsubscribes exactly once through lifecycle cleanup', () => {
    const eventSource = createEventSource();
    const lifecycle = createAdapterLifecycle();
    const listener = vi.fn();
    const settings = {theme: 'day'};
    const contract = createAppSettingsContract({get: () => settings, set: vi.fn()}, eventSource.source);
    const unsubscribe = contract.subscribe(listener, lifecycle);

    expect(eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)).toBe(1);
    eventSource.emit(BACKEND_EVENTS.SETTINGS_UPDATED, {key: 'settings.theme', settings, value: 'night'});
    expect(listener).toHaveBeenCalledWith({
      key: 'settings.theme',
      settings: {theme: 'day'},
      value: 'night'
    });
    expect(listener.mock.calls[0][0].settings).not.toBe(settings);
    unsubscribe();
    lifecycle.dispose();
    expect(eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)).toBe(0);
    expect(listener).toHaveBeenCalledOnce();
  });

  it('keeps the Vue boundary free of Solid and store imports', () => {
    const adapterSource = readFileSync(resolve('src/vue/adapters/appSettings.js'), 'utf8');
    const composableSource = readFileSync(resolve('src/vue/composables/useAppSettings.js'), 'utf8');
    const contractSource = readFileSync(resolve('src/lib/appSettingsContract.js'), 'utf8');
    const boundarySource = adapterSource + composableSource + contractSource;

    expect(boundarySource).not.toMatch(/solid-js|@stores\/appSettings|unwrap\s*\(/);
  });

  it('requires Vue components to consume app settings through the lifecycle-safe composable', () => {
    const productionConsumers = readVueSources().filter(({path, source}) =>
      path.endsWith('.vue') && /settingsAdapter|useAppSettings/.test(source)
    );

    expect(productionConsumers.map(({path}) => path.replace(resolve('.') + '/', '')).sort()).toEqual([
      'src/vue/call/CallCameraSection.vue',
      'src/vue/call/CallSettingsPopup.vue',
      'src/vue/settings/AppSettingsContractHarness.vue'
    ]);
    for(const {path, source} of productionConsumers) {
      expect(source, path).toMatch(/useAppSettings/);
      expect(source, path).not.toMatch(/createAppSettingsAdapter|settingsAdapter\.subscribe|@stores\/appSettings|solid-js(?:\/store)?/);
    }
  });
});
