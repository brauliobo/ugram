import {PEER_FULL_TTL} from '@appManagers/constants';
import rootScope from '@lib/rootScope';
import {createSwrStore, defineSwrQuery} from '@stores/swr';
import backend from '@backend';

export function createFullPeersStore(options) {
  return createSwrStore({
    clearInterval: options.clearInterval,
    clearTimeout: options.clearTimeout,
    get: (peerId, {fresh}) => options.getProfile(peerId, fresh),
    key: (peerId) => peerId,
    now: options.now,
    setInterval: options.setInterval,
    setTimeout: options.setTimeout,
    subscribe: options.subscribe,
    ttl: options.ttl
  });
}

export const fullPeersStore = defineSwrQuery({
  get: (peerId, {fresh}) => backend.profile.getProfileByPeerId(peerId, fresh),
  key: (peerId) => peerId,
  name: 'fullPeer',
  subscribe: (listener) => rootScope.addEventListener('peer_full_update', listener),
  ttl: PEER_FULL_TTL
});

export const getFullPeerAccessor = (peerId) => fullPeersStore.getAccessor(peerId);
/** Sync read of the cached fullPeer (no fetch, no reactive subscription). */
export const getCachedFullPeer = (peerId) => fullPeersStore.getCached(peerId);
