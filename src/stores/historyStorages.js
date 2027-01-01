import backend from '@backend';
import {MOUNT_CLASS_TO} from '@config/debug';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import host from '@/host';

const readUpdate = (value, update) => typeof update === 'function' ? update(value) : update;

function applyUpdate(historyStorage, args) {
  if(args.length === 1) {
    const patch = readUpdate(historyStorage, args[0]);
    for(const [key, value] of Object.entries(patch)) {
      if(value === undefined) delete historyStorage[key];
      else historyStorage[key] = value;
    }
    return {path: [], value: patch};
  }

  const path = args.slice(0, -1);
  const lastKey = path.at(-1);
  const parent = path.slice(0, -1).reduce((value, key) => value[key], historyStorage);
  const value = readUpdate(parent[lastKey], args.at(-1));
  if(value === undefined) delete parent[lastKey];
  else parent[lastKey] = value;
  return {path, value};
}

export function createHistoryStoragesStore(options = {}) {
  const cache = {};
  const getBackingMap = options.getBackingMap || (options.backingMap ? () => options.backingMap : null);
  const createStorage = options.createHistoryStorage || ((key) => backend.model.message.createHistoryStorage(key));

  const createEntry = (key) => {
    const backingMap = getBackingMap ? getBackingMap() : null;
    const historyStorage = backingMap ?
      (backingMap[key] || (backingMap[key] = createStorage(key))) :
      createStorage(key);
    const source = createObservableSnapshot({change: undefined, revision: 0, value: historyStorage});
    const accessor = () => historyStorage;
    accessor.getSnapshot = accessor;
    accessor.subscribe = (listener) => source.subscribe(({change, value}) => listener(value, change));
    const notifyExternal = (change) => {
      const snapshot = source.getSnapshot();
      source.setSnapshot({change, revision: snapshot.revision + 1, value: historyStorage});
    };
    const setHistoryStorage = (...args) => {
      const change = applyUpdate(historyStorage, args);
      notifyExternal(change);
    };
    setHistoryStorage.accessor = accessor;
    setHistoryStorage.notifyExternal = notifyExternal;
    return [historyStorage, setHistoryStorage];
  };

  const use = (key) => cache[key] || (cache[key] = createEntry(key));

  return {
    cache,
    changeKey(key, newKey) {
      cache[newKey] = cache[key];
      delete cache[key];
    },
    delete(key) {
      delete cache[key];
    },
    get(key) {
      if(!key) return;
      return use(key)[0];
    },
    getAccessor(key) {
      if(!key) return;
      return use(key)[1].accessor;
    },
    handleExternal(event) {
      if(!event) return;
      if(event.type === 'rename') {
        if(cache[event.key]) {
          cache[event.newKey] = cache[event.key];
          delete cache[event.key];
          cache[event.newKey][1].notifyExternal({path: ['key'], value: event.newKey});
        }
        return;
      }
      if(event.type === 'clear') {
        const entry = cache[event.key];
        if(event.shouldDelete) {
          delete cache[event.key];
        }
        entry?.[1].notifyExternal({path: [], value: event.patch});
        return;
      }
      if(event.type === 'patch') {
        const entry = cache[event.key];
        entry?.[1].notifyExternal({path: [], value: event.patch});
        return;
      }
      if(event.type === 'set') {
        const entry = cache[event.key];
        entry?.[1].notifyExternal({path: event.path, value: event.value});
      }
    },
    iterate(callback) {
      for(const key in cache) callback(key, cache[key]);
    },
    use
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
export const _useHistoryStorage = (key) => historyStoragesStore.use(key);
export const _deleteHistoryStorage = (key) => historyStoragesStore.delete(key);
export const _changeHistoryStorageKey = (key, newKey) => historyStoragesStore.changeKey(key, newKey);
export const _iterateHistoryStorages = (callback) => historyStoragesStore.iterate(callback);

MOUNT_CLASS_TO && (MOUNT_CLASS_TO.historyStorages = historyStoragesStore.cache);
