import {buildService} from './helpers';
import {MEMORY_ENTITY_TYPES, makeMemoryPeerRef} from '../entities';
import {memoryPeerModel} from '../model/core';

export function createMemoryPeersService(store, _events, context) {
  const peekPeer = (peerId) => store.getPeer(peerId);

  return buildService('peers', context, {
    getPeer: (peerId) => peekPeer(peerId),
    getPeerId: (ref) => memoryPeerModel.peerId(ref),
    getPeerPhoto: (peerId) => peekPeer(peerId)?.avatar ?? undefined,
    getPeerUsername: (peerId) => peekPeer(peerId)?.handle ?? '',
    getPeerString: (peerId) => `mem:${peerId}`,
    getDialogType: (peerId) => (store.dialogs.has(peerId) ? 'dialogs' : undefined),
    isAnyGroup: (peerId) => memoryPeerModel.isAnyGroup(peekPeer(peerId)),
    isBot: (peerId) => memoryPeerModel.isBot(peekPeer(peerId)),
    isBotforum: () => false,
    isBroadcast: (peerId) => memoryPeerModel.isBroadcast(peekPeer(peerId)),
    isBroadcastGroup: () => false,
    isChannel: (peerId) => memoryPeerModel.isChannel(peekPeer(peerId)),
    isContact: (peerId) => memoryPeerModel.isContact(peekPeer(peerId)),
    isForum: (peerId) => memoryPeerModel.isForum(peekPeer(peerId)),
    isMegagroup: (peerId) => memoryPeerModel.isMegagroup(peekPeer(peerId)),
    isMonoforum: () => false,
    isRegularUser: (peerId) => {
      const p = peekPeer(peerId);
      return Boolean(p && p.entityType === MEMORY_ENTITY_TYPES.USER && !p.flags.bot && !p.flags.deleted);
    },
    isSavedDialog: (peerId) => Number(peerId) === store.myId,
    noForwards: (peerId) => memoryPeerModel.hasNoForwards(peekPeer(peerId)),
    canPinMessage: (peerId) => memoryPeerModel.canPinMessage(peekPeer(peerId)),
    canManageDirectMessages: () => false,
    resolvePeerRef: (peerId) => makeMemoryPeerRef(peerId),
    resolveOutputPeer: (peerId) => makeMemoryPeerRef(peerId),
    subscribePeers: (listener) => {
      store.peerSubscribers.add(listener);
      return () => store.peerSubscribers.delete(listener);
    }
  }, {
    peekPeer,
    peekAllPeers: () => {
      const all = {};
      for(const [id, user] of store.users) all[id] = user;
      for(const [id, chat] of store.chats) all[-Math.abs(id)] = chat;
      return Object.freeze(all);
    },
    peekIsAnyGroup: (peerId) => memoryPeerModel.isAnyGroup(peekPeer(peerId)),
    peekIsBot: (peerId) => memoryPeerModel.isBot(peekPeer(peerId)),
    peekIsBotforum: () => false,
    peekIsBroadcast: (peerId) => memoryPeerModel.isBroadcast(peekPeer(peerId)),
    peekIsBroadcastGroup: () => false,
    peekIsChannel: (peerId) => memoryPeerModel.isChannel(peekPeer(peerId)),
    peekIsForum: (peerId) => memoryPeerModel.isForum(peekPeer(peerId)),
    peekIsMegagroup: (peerId) => memoryPeerModel.isMegagroup(peekPeer(peerId)),
    peekIsMonoforum: () => false,
    peekIsAnonymousSending: () => false,
    peekCanManageBotforumTopics: () => false,
    peekCanManageDirectMessages: () => false
  });
}
