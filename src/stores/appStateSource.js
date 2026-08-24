import rootScope from '@lib/rootScope';
import {createObservableSnapshot} from '@helpers/observableSnapshot';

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
  const state = {};
  const observable = createObservableSnapshot(state, {equals: () => false});
  const persist = options.persist || ((key, value) => rootScope.managers.appStateManager.setByKey(key, value));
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
    path.slice(0, -1).forEach((key) => {
      if(!isRecord(target[key]) && !Array.isArray(target[key])) {
        target[key] = {};
      }
      target = target[key];
    });
    const key = path.at(-1);
    const value = typeof next === 'function' ? next(target[key]) : next;
    target[key] = reconcileValue(target[key], value);
  };
  const setSilent = (...args) => {
    if(args.length === 1 && isRecord(args[0])) {
      const paths = Object.keys(args[0]).map((key) => [key]);
      paths.forEach(([key]) => applyPath([key], args[0][key]));
      if(paths.length) {
        notify(paths);
      }
      return state;
    }

    const next = args.at(-1);
    const path = args.slice(0, -1);
    if(!path.length) {
      throw new Error('App state updates require a key');
    }
    applyPath(path, next);
    notify([path]);
    return state;
  };
  const set = (...args) => {
    const key = args[0];
    setSilent(...args);
    return persist(key, state[key]);
  };

  return {
    getSnapshot: observable.getSnapshot,
    set,
    setSilent,
    subscribe(listener) {
      return observable.subscribe((snapshot) => listener(snapshot, latestChange));
    }
  };
}

export const appStateSource = createAppStateSource();
export const getAppState = appStateSource.getSnapshot;
export const setAppState = appStateSource.set;
export const setAppStateSilent = appStateSource.setSilent;
