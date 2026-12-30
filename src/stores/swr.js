import {createObservableSnapshot} from '@helpers/observableSnapshot';
import LruCache from '@helpers/lruCache';
import deepEqual from '@helpers/object/deepEqual';
import {assignObject} from '@helpers/object/reconcileValue';

export const DEFAULT_SWR_MAX_ENTRIES = 250;

const queries = new Map();

function defaultKey(args) {
  return args;
}

function isThenable(value) {
  return !!value && typeof value.then === 'function';
}

export function createSwrStore(options) {
  const maxEntries = options.maxEntries ?? DEFAULT_SWR_MAX_ENTRIES;
  const entries = new LruCache({
    maxSize: maxEntries,
    isPinned: (_key, entry) => entry.subscribers > 0 || entry.inFlight.size > 0,
    onEvict: (_key, entry) => deactivate(entry)
  });
  const keyOf = options.key || defaultKey;
  const ttl = options.ttl;
  const reconcile = options.reconcile || assignObject;

  const getEntry = (args) => {
    const key = keyOf(args);
    let entry = entries.get(key);
    if(entry) return entry;

    const source = createObservableSnapshot({revision: 0, value: undefined});
    entry = {args, expiration: 0, inFlight: new Map(), interval: 0, key, requestVersion: 0, source, subscribers: 0, timeout: 0};
    const accessor = () => source.getSnapshot().value;
    accessor.getSnapshot = accessor;
    accessor.request = (fresh) => request(entry.args, fresh);
    accessor.subscribe = (listener) => {
      const unsubscribe = source.subscribe(({value}) => listener(value));
      const wasZero = entry.subscribers++ === 0;
      if(!entries.has(entry.key)) {
        entries.set(entry.key, entry);
      } else {
        entries.touch(entry.key);
      }
      if(wasZero) activate(entry);
      let subscribed = true;
      return () => {
        if(!subscribed) return;
        subscribed = false;
        unsubscribe();
        if(--entry.subscribers === 0) {
          deactivate(entry);
          entries.evict();
        }
      };
    };
    entry.accessor = accessor;
    entries.set(key, entry);
    return entry;
  };

  const apply = (entry, next) => {
    const snapshot = entry.source.getSnapshot();
    if(deepEqual(snapshot.value, next)) return;
    entry.source.setSnapshot({revision: snapshot.revision + 1, value: reconcile(snapshot.value, next)});
  };

  const request = (args, fresh) => {
    const entry = getEntry(args);
    const flightKey = String(fresh);
    if(entry.inFlight.has(flightKey)) return entry.inFlight.get(flightKey);
    const version = ++entry.requestVersion;
    const finish = (value) => {
      if(version !== entry.requestVersion) return entry.source.getSnapshot().value;
      if(fresh !== false && ttl) entry.expiration = options.now() + ttl;
      apply(entry, value);
      return entry.source.getSnapshot().value;
    };
    const result = options.get(args, {fresh});
    if(!isThenable(result)) {
      return Promise.resolve(finish(result));
    }
    const promise = result.then(finish).finally(() => {
      if(entry.inFlight.get(flightKey) === promise) entry.inFlight.delete(flightKey);
      if(entry.inFlight.size === 0 && entry.subscribers === 0) entries.evict();
    });
    entry.inFlight.set(flightKey, promise);
    return promise;
  };

  function startPolling(entry) {
    if(options.setInterval && entry.subscribers > 0) {
      entry.interval = options.setInterval(() => request(entry.args, true), ttl);
    }
  }

  function activate(entry) {
    if(!entry.expiration || !entry.source.getSnapshot().value) void request(entry.args, false);
    if(!ttl) return;
    const delay = entry.expiration - options.now();
    if(delay > 0 && options.setTimeout) {
      entry.timeout = options.setTimeout(() => {
        entry.timeout = 0;
        if(entry.subscribers === 0) return;
        void request(entry.args, true);
        startPolling(entry);
      }, delay);
      return;
    }
    startPolling(entry);
  }

  function deactivate(entry) {
    options.clearInterval?.(entry.interval);
    options.clearTimeout?.(entry.timeout);
    entry.interval = entry.timeout = 0;
  }

  options.subscribe?.((args) => {
    const entry = entries.get(keyOf(args));
    if(!entry) return;
    if(entry.subscribers === 0 && entry.inFlight.size === 0) {
      entry.expiration = 0;
      return;
    }
    void request(args, undefined);
  });
  return {
    getAccessor: (args) => getEntry(args).accessor,
    getCached: (args) => entries.get(keyOf(args))?.source.getSnapshot().value,
    getSize: () => entries.size,
    request
  };
}

export function defineSwrQuery(spec) {
  if(!spec?.name) throw new Error('defineSwrQuery requires a name');
  if(queries.has(spec.name)) throw new Error(`duplicate SWR query: ${spec.name}`);
  const store = createSwrStore({
    clearInterval: spec.clearInterval || ((timer) => clearInterval(timer)),
    clearTimeout: spec.clearTimeout || ((timer) => clearTimeout(timer)),
    get: spec.get,
    key: spec.key,
    maxEntries: spec.maxEntries,
    now: spec.now || Date.now,
    reconcile: spec.reconcile,
    setInterval: spec.setInterval || ((callback, delay) => setInterval(callback, delay)),
    setTimeout: spec.setTimeout || ((callback, delay) => setTimeout(callback, delay)),
    subscribe: spec.subscribe,
    ttl: spec.ttl
  });
  queries.set(spec.name, {name: spec.name, store, ttl: spec.ttl});
  return store;
}

export function getDefinedSwrQueries() {
  return [...queries.values()];
}

export function unregisterSwrQuery(name) {
  queries.delete(name);
}
