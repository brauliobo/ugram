import {mountVueRegion} from '@/vue';
import {SETTINGS_INIT} from '@config/state';
import DataStorageE2eHarness from '@components/vueTabs/DataStorageE2eHarness.vue';

function createSettingsAdapter() {
  const settings = structuredClone(SETTINGS_INIT);
  const listeners = new Set();
  const notify = () => listeners.forEach(listener => listener({settings: structuredClone(settings)}));
  return {
    getSnapshot: () => structuredClone(settings),
    getSettings: () => structuredClone(settings),
    async set(key, value) {
      settings[key] = structuredClone(value);
      notify();
    },
    async setPath(path, value) {
      let target = settings;
      for(const key of path.slice(0, -1))
        target = target[key];
      target[path.at(-1)] = structuredClone(value);
      notify();
    },
    subscribe(listener, lifecycle) {
      listeners.add(listener);
      const unsubscribe = () => listeners.delete(listener);
      lifecycle.onDispose(unsubscribe);
      return unsubscribe;
    }
  };
}

function createI18nAdapter() {
  let snapshot = {isRTL: false, prefix: ''};
  const listeners = new Set();
  return {
    getSnapshot: () => snapshot,
    setLocale(next) {
      snapshot = {...snapshot, ...next};
      listeners.forEach(listener => listener(snapshot));
    },
    subscribe(listener, lifecycle) {
      listeners.add(listener);
      const unsubscribe = () => listeners.delete(listener);
      lifecycle.onDispose(unsubscribe);
      return unsubscribe;
    },
    t: (key, args = []) => `${snapshot.prefix}${key}${args.length ? ` ${args.join(', ')}` : ''}`
  };
}

function createQuotaController() {
  const listeners = new Set();
  let state = {
    cachedFilesSizes: {status: 'loading'},
    cachedVideoStreamChunksSize: {status: 'loading'}
  };
  let finishLoad;
  let finishClearFiles;
  let disposeCount = 0;
  let clearFilesCount = 0;
  const notify = () => listeners.forEach(listener => listener(state));
  return {
    get clearFilesCount() {
      return clearFilesCount;
    },
    get disposeCount() {
      return disposeCount;
    },
    finishLoad() {
      finishLoad?.();
    },
    finishClearFiles() {
      finishClearFiles?.();
    },
    load() {
      return new Promise(resolve => {
        finishLoad = () => {
          state = {
            cachedFilesSizes: {
              status: 'ready',
              value: {
                totalSize: 100,
                collectedSizeByTypes: {images: 10, videos: 20, stickers: 30, other: 40}
              }
            },
            cachedVideoStreamChunksSize: {status: 'ready', value: 50}
          };
          notify();
          resolve();
        };
      });
    },
    clearCachedFiles() {
      clearFilesCount++;
      return new Promise(resolve => {
        finishClearFiles = () => {
          state = {...state, cachedFilesSizes: {
            status: 'ready',
            value: {totalSize: 0, collectedSizeByTypes: {images: 0, videos: 0, stickers: 0, other: 0}}
          }};
          notify();
          resolve();
        };
      });
    },
    async clearCachedVideoStreamChunks() {},
    async clearAllCachedData() {},
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
    dispose() {
      disposeCount++;
      listeners.clear();
    }
  };
}

export function mountDataStorageE2E() {
  const host = document.createElement('div');
  host.className = 'data-storage-e2e-host';
  document.body.append(host);
  const settingsAdapter = createSettingsAdapter();
  const i18nAdapter = createI18nAdapter();
  const quotaController = createQuotaController();
  const mount = mountVueRegion({
    component: DataStorageE2eHarness,
    target: host,
    props: {settingsAdapter, i18nAdapter, storageQuotaController: quotaController}
  });
  const state = {
    destroy() {
      mount.unmount();
      host.remove();
    },
    finishLoad: () => quotaController.finishLoad(),
    finishClearFiles: () => quotaController.finishClearFiles(),
    getSettings: () => settingsAdapter.getSettings(),
    setLocale: next => i18nAdapter.setLocale(next)
  };
  Object.defineProperties(state, {
    clearFilesCount: {get: () => quotaController.clearFilesCount},
    disposeCount: {get: () => quotaController.disposeCount}
  });
  window.__dataStorageE2E = state;
  return state;
}
