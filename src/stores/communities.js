import isCollapsedCommunity from '@appManagers/utils/communities/isCollapsedCommunity';
import deepEqual from '@helpers/object/deepEqual';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import rootScope from '@lib/rootScope';
import {appState} from '@stores/appState';
import {usePeers} from '@stores/peers';

const isObject = (value) => value !== null && typeof value === 'object';
const read = (value) => typeof value === 'function' ? value() : value;
const isCommunity = (peer) => peer?._ === 'community' || peer?._ === 'communityForbidden';

function clone(value) {
  if(Array.isArray(value)) return value.map(clone);
  if(!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
}

function reconcileValue(current, next) {
  if(deepEqual(current, next)) return current;
  if(!isObject(current) || !isObject(next) || Array.isArray(current) || Array.isArray(next)) {
    return clone(next);
  }
  for(const key of Object.keys(current)) {
    if(!(key in next)) delete current[key];
  }
  for(const [key, value] of Object.entries(next)) {
    current[key] = reconcileValue(current[key], value);
  }
  return current;
}

export function collectCollapsedCommunityDialogsKey(peers, dialogs, joinedCommunityIds) {
  const communityIds = new Set(joinedCommunityIds || []);
  for(const communityId of Object.keys(dialogs)) communityIds.add(communityId.toChatId());
  return [...communityIds]
    .filter((communityId) => isCollapsedCommunity(peers[communityId.toPeerId(true)]))
    .sort((a, b) => +a - +b)
    .map((communityId) => {
      const peerIds = dialogs[communityId]?.dialogs.map(({peerId}) => peerId).sort((a, b) => a - b) || [];
      return `${communityId}:${peerIds.join(',')}`;
    }).join(';');
}

export function createCommunitiesStore(options) {
  const observable = createObservableSnapshot({dialogs: {}, fulls: {}, requests: {}, revision: 0});
  const cleanups = [];
  const publish = () => observable.setSnapshot((snapshot) => ({...snapshot, revision: snapshot.revision + 1}));
  const reconcileEntry = (name, key, value) => {
    const map = observable.getSnapshot()[name];
    if(value === undefined) {
      if(!(key in map)) return false;
      delete map[key];
    }
    else {
      if(deepEqual(map[key], value)) return false;
      map[key] = reconcileValue(map[key], value);
    }
    publish();
    return true;
  };
  const reconcileMap = (name, value) => {
    const map = observable.getSnapshot()[name];
    if(deepEqual(map, value)) return false;
    for(const key of Object.keys(map)) {
      if(!(key in value)) delete map[key];
    }
    for(const [key, item] of Object.entries(value)) map[key] = reconcileValue(map[key], item);
    publish();
    return true;
  };
  const accessor = (select) => createSnapshotAccessor(observable, select);
  const store = {
    getSnapshot: observable.getSnapshot,
    subscribe: observable.subscribe,
    getCommunityDialogs: () => observable.getSnapshot().dialogs,
    getCommunityFulls: () => observable.getSnapshot().fulls,
    useCommunity: (id) => accessor(() => {
      const community = options.getPeers()[read(id)?.toPeerId(true)];
      return isCommunity(community) ? community : undefined;
    }),
    useCommunityFull: (id) => accessor((snapshot) => snapshot.fulls[read(id)]),
    useCommunityDialog: (id) => accessor((snapshot) => snapshot.dialogs[read(id)]),
    useCommunityPeerLinkRequests: (id) => accessor((snapshot) => snapshot.requests[read(id)]),
    useCommunityPendingRequestsCount: (id) => accessor((snapshot) => {
      const communityId = read(id);
      return snapshot.requests[communityId]?.totalCount ?? snapshot.fulls[communityId]?.peer_link_requests_pending ?? 0;
    }),
    useJoinedCommunities: () => accessor(() => {
      const ids = options.getJoinedCommunityIds();
      if(!ids) return null;
      const peers = options.getPeers();
      const communities = ids.map((id) => peers[id.toPeerId(true)]).filter(isCommunity);
      return communities.length === ids.length ? communities : null;
    }),
    useCollapsedCommunityDialogsKey: () => accessor((snapshot) => {
      return collectCollapsedCommunityDialogsKey(options.getPeers(), snapshot.dialogs, options.getJoinedCommunityIds());
    }),
    reconcileCommunityFull: (id, value) => reconcileEntry('fulls', id, value),
    reconcileCommunityFulls: (value) => reconcileMap('fulls', value),
    reconcileCommunityDialog: (id, value) => reconcileEntry('dialogs', id, value),
    reconcileCommunityDialogs: (value) => reconcileMap('dialogs', value),
    reconcileCommunityPeerLinkRequestsState: (id, value) => reconcileEntry('requests', id, value),
    reconcileCommunityPeerLinkRequests: (value) => reconcileMap('requests', value),
    dispose() {
      cleanups.splice(0).forEach((cleanup) => cleanup());
    }
  };
  for(const subscribe of options.subscribeDerived || []) {
    const cleanup = subscribe(publish);
    if(cleanup) cleanups.push(cleanup);
  }
  return store;
}

const peers = usePeers();
const subscribeRootScope = (event, listener) => {
  rootScope.addEventListener(event, listener);
  return () => rootScope.removeEventListener(event, listener);
};
export const communitiesStore = createCommunitiesStore({
  getPeers: () => peers,
  getJoinedCommunityIds: () => appState.joinedCommunityIds,
  subscribeDerived: [
    (listener) => subscribeRootScope('peer_cache_update', listener),
    (listener) => subscribeRootScope('app_state_cache_update', (key) => {
      if(key === 'joinedCommunityIds') listener();
    })
  ]
});

export const useCommunityDialogs = () => communitiesStore.getCommunityDialogs();
export const useCollapsedCommunityDialogsKey = () => communitiesStore.useCollapsedCommunityDialogsKey();
export const useCommunityFulls = () => communitiesStore.getCommunityFulls();
export const useJoinedCommunities = () => communitiesStore.useJoinedCommunities();
export const useCommunity = (id) => communitiesStore.useCommunity(id);
export const useCommunityFull = (id) => communitiesStore.useCommunityFull(id);
export const useCommunityDialog = (id) => communitiesStore.useCommunityDialog(id);
export const useCommunityPeerLinkRequests = (id) => communitiesStore.useCommunityPeerLinkRequests(id);
export const useCommunityPendingRequestsCount = (id) => communitiesStore.useCommunityPendingRequestsCount(id);
export const reconcileCommunityFull = (id, value) => communitiesStore.reconcileCommunityFull(id, value);
export const reconcileCommunityFulls = (value) => communitiesStore.reconcileCommunityFulls(value);
export const reconcileCommunityDialog = (id, value) => communitiesStore.reconcileCommunityDialog(id, value);
export const reconcileCommunityDialogs = (value) => communitiesStore.reconcileCommunityDialogs(value);
export const reconcileCommunityPeerLinkRequestsState = (id, value) => communitiesStore.reconcileCommunityPeerLinkRequestsState(id, value);
export const reconcileCommunityPeerLinkRequests = (value) => communitiesStore.reconcileCommunityPeerLinkRequests(value);
