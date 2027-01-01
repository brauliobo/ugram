import {buildService, subscribeByPeer} from './helpers';

export function createMemoryPeersService(store, _events, context) {
  const peek = (peerId) => store.getPeer(peerId);
  return buildService('peers', context, {
    get: (peerId) => peek(peerId),
    resolveFromMessage: ({peerId}) => store.getPeer(peerId)
  }, {
    subscribe: subscribeByPeer(store.peerSubscribers),
    peek,
    peekAll: () => {
      const all = {};
      for(const [id, user] of store.users) all[id] = user;
      for(const [id, chat] of store.chats) all[-Math.abs(id)] = chat;
      return Object.freeze(all);
    }
  });
}
