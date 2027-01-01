import backend from '@backend';
import {MOUNT_CLASS_TO} from '@config/debug';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import host from '@/host';

export function createHistoryStoragesStore(options) {
  const cache = {};
  const getBackingMap = options.getBackingMap || (() => options.backingMap);

  const createEntry = (key) => {
    const backingMap = getBackingMap();
    const historyStorage = backingMap[key] ??= backend.model.message.createHistoryStorage(key);
    const source = createObservableSnapshot({change: undefined, revision: 0, value: historyStorage});
    const accessor = () => historyStorage;
    accessor.getSnapshot = accessor;
    accessor.subscribe = (listener) => source.subscribe(({change, value}) => listener(value, change));
    const notifyExternal = (change) => {
      const snapshot = source.getSnapshot();
      source.setSnapshot({change, revision: snapshot.revision + 1, value: historyStorage});
    };
    return {accessor, notifyExternal};
  };

  const use = (key) => cache[key] || (cache[key] = createEntry(key));

  return {
    cache,
    get(key) {
      if(!key) return;
      return use(key).accessor();
    },
    getAccessor(key) {
      if(!key) return;
      return use(key).accessor;
    },
    handleExternal(event) {
      if(!event) return;
      if(event.type === 'rename') {
        if(cache[event.key]) {
          cache[event.newKey] = cache[event.key];
          delete cache[event.key];
          cache[event.newKey].notifyExternal({path: ['key'], value: event.newKey});
        }
        return;
      }
      if(event.type === 'clear') {
        const entry = cache[event.key];
        if(event.shouldDelete) {
          delete cache[event.key];
        }
        entry?.notifyExternal({path: [], value: event.patch});
        return;
      }
      if(event.type === 'patch') {
        const entry = cache[event.key];
        entry?.notifyExternal({path: [], value: event.patch});
        return;
      }
      if(event.type === 'set') {
        const entry = cache[event.key];
        entry?.notifyExternal({path: event.path, value: event.value});
      }
    }
  };
}

export const historyStoragesStore = createHistoryStoragesStore({
  getBackingMap: () => host.history.peekStorages()
});

let historyStoragesBackendUnsubscribe = null;

export function initHistoryStoragesBackendSync() {
  if(historyStoragesBackendUnsubscribe) {
    return () => disposeHistoryStoragesBackendSync();
  }
  historyStoragesBackendUnsubscribe = host.history.subscribeStorages((event) => {
    historyStoragesStore.handleExternal(event);
  });
  return () => disposeHistoryStoragesBackendSync();
}

export function disposeHistoryStoragesBackendSync() {
  historyStoragesBackendUnsubscribe?.();
  historyStoragesBackendUnsubscribe = null;
}

export default function useHistoryStorage(key) {
  return historyStoragesStore.get(key);
}

export const getHistoryStorageAccessor = (key) => historyStoragesStore.getAccessor(key);

MOUNT_CLASS_TO && (MOUNT_CLASS_TO.historyStorages = historyStoragesStore.cache);
