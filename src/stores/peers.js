import deepEqual from '@helpers/object/deepEqual';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';

const read = (value) => typeof value === 'function' ? value() : value;
const isObject = (value) => value !== null && typeof value === 'object';

function clone(value) {
  if(Array.isArray(value)) return value.map(clone);
  if(!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
}

function reconcileValue(current, next) {
  if(deepEqual(current, next)) return current;
  if(!isObject(current) || !isObject(next) || Array.isArray(current) !== Array.isArray(next)) {
    return clone(next);
  }

  if(Array.isArray(current)) {
    current.length = next.length;
    for(let index = 0; index < next.length; ++index) {
      current[index] = reconcileValue(current[index], next[index]);
    }
    return current;
  }

  for(const key of Object.keys(current)) {
    if(!(key in next)) delete current[key];
  }
  for(const [key, value] of Object.entries(next)) {
    current[key] = reconcileValue(current[key], value);
  }
  return current;
}

export function createPeersStore() {
  const peers = {};
  const source = createObservableSnapshot({change: undefined, revision: 0, value: peers});
  const publish = (change) => source.setSnapshot((snapshot) => ({
    change,
    revision: snapshot.revision + 1,
    value: peers
  }));
  const applyPeer = (peerId, peer) => {
    const current = peers[peerId];
    if(peer === undefined) {
      if(current === undefined) return false;
      delete peers[peerId];
      return true;
    }
    if(deepEqual(current, peer)) return false;
    peers[peerId] = reconcileValue(current, peer);
    return true;
  };
  const accessor = (select) => createSnapshotAccessor(source, ({value}) => select(value));

  return {
    getChat: (chatId) => peers[read(chatId)?.toPeerId(true)],
    getChatAccessor: (chatId) => accessor((snapshot) => snapshot[read(chatId)?.toPeerId(true)]),
    getPeer: (peerId) => peers[read(peerId)],
    getPeerAccessor: (peerId) => accessor((snapshot) => snapshot[read(peerId)]),
    getPeers: () => peers,
    getPeersAccessor: () => accessor((snapshot) => snapshot),
    getUser: (userId) => peers[read(userId)?.toPeerId(false)],
    getUserAccessor: (userId) => accessor((snapshot) => snapshot[read(userId)?.toPeerId(false)]),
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
      publish({peerIds});
      return true;
    },
    source
  };
}

export const peersStore = createPeersStore();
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
