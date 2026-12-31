import backend from '@backend';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import {reconcileValueWithStatus} from '@helpers/object/reconcileValue';

const read = (value) => typeof value === 'function' ? value() : value;

export function createPeersStore(options = {}) {
  const localPeers = options.peers || {};
  const getPeersMap = options.getPeers || (() => localPeers);
  const source = createObservableSnapshot({change: undefined, revision: 0, value: localPeers});
  const publish = (change) => source.setSnapshot((snapshot) => ({
    change,
    revision: snapshot.revision + 1,
    value: getPeersMap()
  }));
  const applyPeer = (peerId, peer) => {
    const peers = getPeersMap();
    const current = peers[peerId];
    if(peer === undefined) {
      if(current === undefined) return false;
      delete peers[peerId];
      return true;
    }
    const {changed, value: reconciled} = reconcileValueWithStatus(current, peer);
    if(!changed) return false;
    peers[peerId] = reconciled;
    return true;
  };
  const accessor = (select, options) => createSnapshotAccessor(source, ({value}) => select(value), options);
  const peerAccessor = (resolvePeerId) => accessor(
    (snapshot) => snapshot[resolvePeerId()],
    {
      shouldNotify: ({change}, previous, next) => {
        if(!change) return !Object.is(previous, next);
        const targetPeerId = resolvePeerId();
        if(targetPeerId === undefined) return !Object.is(previous, next);
        const targetKey = '' + targetPeerId;
        if(change.peerId !== undefined) return '' + change.peerId === targetKey;
        if(change.peerIdsSet) return change.peerIdsSet.has(targetKey);
        if(change.peerIds) return change.peerIds.includes(targetKey);
        return !Object.is(previous, next);
      }
    }
  );

  return {
    getChat: (chatId) => getPeersMap()[read(chatId)?.toPeerId(true)],
    getChatAccessor: (chatId) => peerAccessor(() => read(chatId)?.toPeerId(true)),
    getPeer: (peerId) => getPeersMap()[read(peerId)],
    getPeerAccessor: (peerId) => peerAccessor(() => read(peerId)),
    getPeers: () => getPeersMap(),
    getPeersAccessor: () => accessor((snapshot) => snapshot),
    getUser: (userId) => getPeersMap()[read(userId)?.toPeerId(false)],
    getUserAccessor: (userId) => peerAccessor(() => read(userId)?.toPeerId(false)),
    notifyExternal(change) {
      publish(change);
    },
    reconcilePeer(peerId, peer) {
      if(!applyPeer(peerId, peer)) return false;
      publish({peerId});
      return true;
    },
    reconcilePeers(nextPeers) {
      const peerIds = [];
      for(const [peerId, peer] of Object.entries(nextPeers)) {
        if(applyPeer(peerId, peer)) peerIds.push(peerId);
      }
      if(!peerIds.length) return false;
      publish({peerIds, peerIdsSet: new Set(peerIds)});
      return true;
    },
    source
  };
}

export const peersStore = createPeersStore({getPeers: () => backend.peers.peekAllPeers()});

let peersBackendUnsubscribe = null;

export function initPeersBackendSync() {
  if(peersBackendUnsubscribe) {
    return () => disposePeersBackendSync();
  }
  peersStore.notifyExternal(undefined);
  peersBackendUnsubscribe = backend.peers.subscribePeers((change) => {
    peersStore.notifyExternal(change);
  });
  return () => disposePeersBackendSync();
}

export function disposePeersBackendSync() {
  peersBackendUnsubscribe?.();
  peersBackendUnsubscribe = null;
}

export const peersSource = peersStore.source;
export const getChat = (chatId) => peersStore.getChat(chatId);
export const getChatAccessor = (chatId) => peersStore.getChatAccessor(chatId);
export const getPeer = (peerId) => peersStore.getPeer(peerId);
export const getPeerAccessor = (peerId) => peersStore.getPeerAccessor(peerId);
export const getPeers = () => peersStore.getPeers();
export const getPeersAccessor = () => peersStore.getPeersAccessor();
export const getUser = (userId) => peersStore.getUser(userId);
export const getUserAccessor = (userId) => peersStore.getUserAccessor(userId);
export const reconcilePeer = (peerId, peer) => peersStore.reconcilePeer(peerId, peer);
export const reconcilePeers = (peers) => peersStore.reconcilePeers(peers);
