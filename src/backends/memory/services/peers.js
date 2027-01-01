import {buildService} from './helpers';
import {makeMemoryPeerRef} from '../entities';

export function createMemoryPeersService(store, _events, context) {
  const peekPeer = (peerId) => store.getPeer(peerId);
  return buildService('peers', context, {
    get: (peerId) => peekPeer(peerId),
    getPeer: (peerId) => peekPeer(peerId),
    getPeerString: (peerId) => `mem:${peerId}`,
    resolveFromMessage: ({peerId}) => store.getPeer(peerId),
    resolvePeerRef: (peerId) => makeMemoryPeerRef(peerId),
    resolveOutputPeer: (peerId) => makeMemoryPeerRef(peerId),
    subscribe: (listener) => {
      store.peerSubscribers.add(listener);
      return () => store.peerSubscribers.delete(listener);
    }
  }, {
    peek: peekPeer,
    peekPeer,
    peekAll: () => {
      const all = {};
      for(const [id, user] of store.users) all[id] = user;
      for(const [id, chat] of store.chats) all[-Math.abs(id)] = chat;
      return Object.freeze(all);
    }
  });
}
