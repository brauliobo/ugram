import backend, {BACKEND_EVENTS} from '@backend';
import deepEqual from '@helpers/object/deepEqual';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import reconcileValue from '@helpers/object/reconcileValue';
import {appState} from '@stores/appState';
import {getPeers} from '@stores/peers';

const read = (value) => typeof value === 'function' ? value() : value;
const isCommunity = (peer) => backend.model.peer.isCommunity(peer);

export function collectCollapsedCommunityDialogsKey(peers, dialogs, joinedCommunityIds) {
  const communityIds = new Set(joinedCommunityIds || []);
  for(const communityId of Object.keys(dialogs)) communityIds.add(communityId.toChatId());
  return [...communityIds]
    .filter((communityId) => backend.model.peer.isCollapsedInDialogs(peers[communityId.toPeerId(true)]))
    .sort((a, b) => +a - +b)
    .map((communityId) => {
      const peerIds = dialogs[communityId]?.dialogs.map(({peerId}) => peerId).sort((a, b) => a - b) || [];
      return `${communityId}:${peerIds.join(',')}`;
    }).join(';');
}

export function createCommunitiesStore(options) {
  const localDialogs = options.dialogs || {};
  const localFulls = options.fulls || {};
  const localRequests = options.requests || {};
  const getDialogsMap = options.getDialogs || (() => localDialogs);
  const getFullsMap = options.getFulls || (() => localFulls);
  const getRequestsMap = options.getRequests || (() => localRequests);
  const observable = createObservableSnapshot({
    dialogs: localDialogs,
    fulls: localFulls,
    requests: localRequests,
    revision: 0
  });
  const cleanups = [];
  const knownCommunityPeerIds = new Set();
  let cachedJoinedCommunities;
  const publish = () => observable.setSnapshot((snapshot) => ({
    dialogs: getDialogsMap(),
    fulls: getFullsMap(),
    requests: getRequestsMap(),
    revision: snapshot.revision + 1
  }));
  const isRelevantPeerUpdate = (peerId) => {
    if(peerId === undefined) return true;
    const peers = options.getPeers();
    const peer = peers[peerId];
    const key = String(peerId);
    if(isCommunity(peer)) {
      knownCommunityPeerIds.add(key);
      return true;
    }
    if(knownCommunityPeerIds.has(key)) {
      knownCommunityPeerIds.delete(key);
      return true;
    }
    if(backend.model.peer.linkedCommunityId(peer) !== undefined) {
      return true;
    }
    const numericPeerId = Number(peerId);
    const chatId = Number.isFinite(numericPeerId) && numericPeerId < 0 ? -numericPeerId : undefined;
    if(chatId === undefined) return false;
    const snapshot = observable.getSnapshot();
    if(chatId in snapshot.dialogs || chatId in snapshot.fulls || chatId in snapshot.requests) {
      return true;
    }
    const joinedIds = options.getJoinedCommunityIds();
    return Array.isArray(joinedIds) && joinedIds.some((id) => +id === chatId);
  };
  const onDerivedUpdate = (peerId) => {
    if(!isRelevantPeerUpdate(peerId)) {
      return;
    }
    const numericPeerId = Number(peerId);
    const chatId = Number.isFinite(numericPeerId) && numericPeerId < 0 ? -numericPeerId : undefined;
    const joinedIds = options.getJoinedCommunityIds();
    const affectsJoined = peerId === undefined ||
      (chatId !== undefined && Array.isArray(joinedIds) && joinedIds.some((id) => +id === chatId));
    if(affectsJoined) {
      cachedJoinedCommunities = undefined;
    }
    publish();
  };
  const selectJoinedCommunities = () => {
    const ids = options.getJoinedCommunityIds();
    if(!ids) {
      cachedJoinedCommunities = null;
      return null;
    }
    const peers = options.getPeers();
    const communities = ids.map((id) => peers[id.toPeerId(true)]).filter(isCommunity);
    if(communities.length !== ids.length) {
      cachedJoinedCommunities = null;
      return null;
    }
    if(
      Array.isArray(cachedJoinedCommunities) &&
      cachedJoinedCommunities.length === communities.length &&
      cachedJoinedCommunities.every((item, index) => item === communities[index])
    ) {
      return cachedJoinedCommunities;
    }
    cachedJoinedCommunities = communities;
    return cachedJoinedCommunities;
  };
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
  const accessor = (select, accessorOptions) => createSnapshotAccessor(observable, select, accessorOptions);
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
      return snapshot.requests[communityId]?.totalCount ??
        backend.model.peer.pendingLinkRequestsCount(snapshot.fulls[communityId]) ??
        0;
    }),
    useJoinedCommunities: () => accessor(selectJoinedCommunities, {
      shouldNotify: (_snapshot, previous, next) => previous !== next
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
    notifyExternal: () => publish(),
    dispose() {
      cleanups.splice(0).forEach((cleanup) => cleanup());
    }
  };
  for(const subscribe of options.subscribeDerived || []) {
    const cleanup = subscribe(onDerivedUpdate);
    if(cleanup) cleanups.push(cleanup);
  }
  return store;
}

export const communitiesStore = createCommunitiesStore({
  getDialogs: () => backend.communities.peekAllCommunityDialogs(),
  getFulls: () => backend.communities.peekAllCommunityFull(),
  getRequests: () => backend.communities.peekAllCommunityPeerLinkRequests(),
  getPeers,
  getJoinedCommunityIds: () => appState.joinedCommunityIds
});

let communitiesBackendUnsubscribes = null;

export function initCommunitiesBackendSync() {
  if(communitiesBackendUnsubscribes) {
    return () => disposeCommunitiesBackendSync();
  }
  let prevJoinedIds = appState.joinedCommunityIds;
  communitiesStore.notifyExternal();
  communitiesBackendUnsubscribes = [
    backend.events.on(BACKEND_EVENTS.PEER_CACHE_UPDATE, () => communitiesStore.notifyExternal()),
    backend.events.on(BACKEND_EVENTS.APP_STATE_CACHE_UPDATE, (key) => {
      if(key !== 'joinedCommunityIds') return;
      const nextJoinedIds = appState.joinedCommunityIds;
      if(deepEqual(prevJoinedIds, nextJoinedIds)) return;
      prevJoinedIds = Array.isArray(nextJoinedIds) ? nextJoinedIds.slice() : nextJoinedIds;
      communitiesStore.notifyExternal();
    }),
    backend.communities.subscribeCommunityFull(() => communitiesStore.notifyExternal()),
    backend.communities.subscribeCommunityDialogs(() => communitiesStore.notifyExternal()),
    backend.communities.subscribeCommunityPeerLinkRequests(() => communitiesStore.notifyExternal())
  ];
  return () => disposeCommunitiesBackendSync();
}

export function disposeCommunitiesBackendSync() {
  if(!communitiesBackendUnsubscribes) {
    return;
  }
  const toRun = communitiesBackendUnsubscribes;
  communitiesBackendUnsubscribes = null;
  for(const unsubscribe of toRun) {
    unsubscribe();
  }
}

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
