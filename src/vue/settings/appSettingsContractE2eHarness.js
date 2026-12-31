import {mountVue} from '@/vue';
import {createAppSettingsAdapter} from '@/vue/adapters';
import AppSettingsContractHarness from '@/vue/settings/AppSettingsContractHarness.vue';
import {BACKEND_EVENTS} from '@backend';

function createEventSource() {
  const listeners = new Map();

  return {
    addEventListener(name, listener) {
      const namedListeners = listeners.get(name) || new Set();
      namedListeners.add(listener);
      listeners.set(name, namedListeners);
    },
    emit(name, payload) {
      listeners.get(name)?.forEach((listener) => listener(payload));
    },
    listenerCount(name) {
      return listeners.get(name)?.size || 0;
    },
    removeEventListener(name, listener) {
      listeners.get(name)?.delete(listener);
    }
  };
}

export function mountAppSettingsContractE2eHarness() {
  let settings = {
    notifications: {desktop: true},
    theme: 'day'
  };
  const eventSource = createEventSource();
  const source = {
    get: () => settings,
    set(...args) {
      const value = args.pop();
      const path = args;
      let target = settings;
      path.slice(0, -1).forEach((key) => {
        target = target[key];
      });
      target[path.at(-1)] = value;
      return Promise.resolve();
    }
  };
  const host = document.createElement('div');
  host.id = 'app-settings-contract-e2e-host';
  document.body.append(host);
  const mounted = mountVue({
    component: AppSettingsContractHarness,
    props: {
      settingsAdapter: createAppSettingsAdapter(source, eventSource)
    },
    target: host
  });
  const api = {
    destroy() {
      mounted.unmount();
      host.remove();
      delete window.__appSettingsContractE2E;
    },
    emitTheme(theme) {
      settings = {...settings, theme};
      eventSource.emit(BACKEND_EVENTS.SETTINGS_UPDATED, {
        key: 'settings.theme',
        settings,
        value: theme
      });
    },
    getListenerCount: () => eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)
  };

  window.__appSettingsContractE2E = api;
  return api;
}
