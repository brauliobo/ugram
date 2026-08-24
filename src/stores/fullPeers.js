import {PEER_FULL_TTL} from '@appManagers/constants';
import deepEqual from '@helpers/object/deepEqual';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import rootScope from '@lib/rootScope';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function createFullPeersStore(options) {
  const entries = new Map();

  const getEntry = (peerId) => {
    let entry = entries.get(peerId);
    if(entry) return entry;

    const source = createObservableSnapshot({revision: 0, value: undefined});
    entry = {expiration: 0, inFlight: new Map(), interval: 0, peerId, requestVersion: 0, source, subscribers: 0, timeout: 0};
    const accessor = () => source.getSnapshot().value;
    accessor.getSnapshot = accessor;
    accessor.subscribe = (listener) => {
      const unsubscribe = source.subscribe(({value}) => listener(value));
      if(entry.subscribers++ === 0) activate(entry);
      let subscribed = true;
      return () => {
        if(!subscribed) return;
        subscribed = false;
        unsubscribe();
        if(--entry.subscribers === 0) deactivate(entry);
      };
    };
    entry.accessor = accessor;
    entries.set(peerId, entry);
    return entry;
  };

  const apply = (entry, next) => {
    const snapshot = entry.source.getSnapshot();
    if(deepEqual(snapshot.value, next)) return;
    let value = next;
    if(isObject(snapshot.value) && isObject(next)) {
      value = snapshot.value;
      for(const key of Object.keys(value)) if(!(key in next)) delete value[key];
      Object.assign(value, next);
    }
    entry.source.setSnapshot({revision: snapshot.revision + 1, value});
  };

  const request = (peerId, overwrite) => {
    const entry = getEntry(peerId);
    const key = String(overwrite);
    if(entry.inFlight.has(key)) return entry.inFlight.get(key);
    const version = ++entry.requestVersion;
    const promise = options.getProfile(peerId, overwrite).then((fullPeer) => {
      if(version !== entry.requestVersion) return entry.source.getSnapshot().value;
      if(overwrite !== false) entry.expiration = options.now() + options.ttl;
      apply(entry, fullPeer);
      return entry.source.getSnapshot().value;
    }).finally(() => {
      if(entry.inFlight.get(key) === promise) entry.inFlight.delete(key);
    });
    entry.inFlight.set(key, promise);
    return promise;
  };

  function activate(entry) {
    if(!entry.expiration || !entry.source.getSnapshot().value) void request(entry.peerId, false);
    const delay = entry.expiration - options.now();
    if(delay > 0) entry.timeout = options.setTimeout(() => request(entry.peerId, true), delay);
    entry.interval = options.setInterval(() => request(entry.peerId, true), options.ttl);
  }

  function deactivate(entry) {
    options.clearInterval(entry.interval);
    options.clearTimeout(entry.timeout);
    entry.interval = entry.timeout = 0;
  }

  options.subscribe((peerId) => void request(peerId, undefined));
  return {
    getAccessor: (peerId) => getEntry(peerId).accessor,
    getCached: (peerId) => entries.get(peerId)?.source.getSnapshot().value,
    request
  };
}

export const fullPeersStore = createFullPeersStore({
  clearInterval: (timer) => clearInterval(timer),
  clearTimeout: (timer) => clearTimeout(timer),
  getProfile: (peerId, overwrite) => rootScope.managers.appProfileManager.getProfileByPeerId(peerId, overwrite),
  now: Date.now,
  setInterval: (callback, delay) => setInterval(callback, delay),
  setTimeout: (callback, delay) => setTimeout(callback, delay),
  subscribe: (listener) => rootScope.addEventListener('peer_full_update', listener),
  ttl: PEER_FULL_TTL
});

export const getFullPeerAccessor = (peerId) => fullPeersStore.getAccessor(peerId);
/** Sync read of the cached fullPeer (no fetch, no reactive subscription). */
export const getCachedFullPeer = (peerId) => fullPeersStore.getCached(peerId);
