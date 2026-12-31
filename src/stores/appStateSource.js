import {createObservableSnapshot} from '@helpers/observableSnapshot';
import deepEqual from '@helpers/object/deepEqual';
import backend from '@backend';

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function reconcileValue(current, next) {
  if(Array.isArray(current) && Array.isArray(next)) {
    current.splice(0, current.length, ...next);
    return current;
  }

  if(isRecord(current) && isRecord(next)) {
    Object.keys(current).forEach((key) => {
      if(!(key in next)) {
        delete current[key];
      }
    });
    Object.entries(next).forEach(([key, value]) => {
      current[key] = reconcileValue(current[key], value);
    });
    return current;
  }

  return next;
}

export function createAppStateSource(options = {}) {
  const state = options.state || {};
  const observable = createObservableSnapshot(state, {equals: () => false});
  const persist = options.persist || ((key, value) => backend.settings.setByKey(key, value));
  let latestChange;

  const notify = (paths) => {
    latestChange = {
      keys: [...new Set(paths.map((path) => path[0]))],
      paths
    };
    observable.setSnapshot(state);
  };
  const applyPath = (path, next) => {
    let target = state;
    let createdIntermediate = false;
    path.slice(0, -1).forEach((key) => {
      if(!isRecord(target[key]) && !Array.isArray(target[key])) {
        target[key] = {};
        createdIntermediate = true;
      }
      target = target[key];
    });
    const key = path.at(-1);
    const hadKey = !createdIntermediate && Object.prototype.hasOwnProperty.call(target, key);
    const previous = target[key];
    const value = typeof next === 'function' ? next(previous) : next;
    if(hadKey && deepEqual(previous, value)) {
      return false;
    }
    target[key] = reconcileValue(previous, value);
    return true;
  };
  const setSilent = (...args) => {
    if(args.length === 1 && isRecord(args[0])) {
      const changedPaths = [];
      for(const key of Object.keys(args[0])) {
        if(applyPath([key], args[0][key])) {
          changedPaths.push([key]);
        }
      }
      if(changedPaths.length) {
        notify(changedPaths);
      }
      return state;
    }

    const next = args.at(-1);
    const path = args.slice(0, -1);
    if(!path.length) {
      throw new Error('App state updates require a key');
    }
    if(applyPath(path, next)) {
      notify([path]);
    }
    return state;
  };
  const set = (...args) => {
    const key = args[0];
    setSilent(...args);
    return persist(key, state[key]);
  };

  return {
    getSnapshot: observable.getSnapshot,
    notifyExternal(paths, nextState) {
      if(nextState && nextState !== state && isRecord(nextState)) {
        for(const key of Object.keys(state)) {
          if(!(key in nextState)) {
            delete state[key];
          }
        }
        for(const key of Object.keys(nextState)) {
          state[key] = reconcileValue(state[key], nextState[key]);
        }
      }
      if(paths?.length) {
        notify(paths);
      }
    },
    set,
    setSilent,
    subscribe(listener) {
      return observable.subscribe((snapshot) => listener(snapshot, latestChange));
    }
  };
}

export const appStateSource = createAppStateSource({});

let appStateBackendUnsubscribe = null;

export function initAppStateBackendSync() {
  if(appStateBackendUnsubscribe) {
    return () => disposeAppStateBackendSync();
  }
  const initialState = backend.settings.peekState();
  if(initialState && Object.keys(initialState).length) {
    appStateSource.notifyExternal(Object.keys(initialState).map((key) => [key]), initialState);
  }
  appStateBackendUnsubscribe = backend.settings.subscribeState(({paths}) => {
    appStateSource.notifyExternal(paths, backend.settings.peekState());
  });
  return () => disposeAppStateBackendSync();
}

export function disposeAppStateBackendSync() {
  appStateBackendUnsubscribe?.();
  appStateBackendUnsubscribe = null;
}

export const getAppState = appStateSource.getSnapshot;
export const setAppState = appStateSource.set;
export const setAppStateSilent = appStateSource.setSilent;
