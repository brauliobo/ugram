import {buildService} from './helpers';
import {MEMORY_ENTITY_TYPES, makeMemoryPeerRef} from '../entities';
import {memoryPeerModel} from '../model/core';

export function createMemoryPeersService(store, _events, context) {
  const peekPeer = (peerId) => store.getPeer(peerId);
  const hasFlag = (peerId, flag) => Boolean(peekPeer(peerId)?.flags[flag]);
  return buildService('peers', context, {
    get: (peerId) => peekPeer(peerId),
    getPeer: (peerId) => peekPeer(peerId),
    getPeerId: (ref) => memoryPeerModel.peerId(ref),
    getPeerPhoto: (peerId) => peekPeer(peerId)?.avatar ?? undefined,
    getPeerUsername: (peerId) => peekPeer(peerId)?.handle ?? '',
    getPeerString: (peerId) => `mem:${peerId}`,
    getDialogType: (peerId) => (store.dialogs.has(peerId) ? 'dialogs' : undefined),
    isAnyGroup: (peerId) => memoryPeerModel.isAnyGroup(peekPeer(peerId)),
    isBot: (peerId) => hasFlag(peerId, 'bot'),
    isBotforum: () => false,
    isBroadcast: (peerId) => memoryPeerModel.isBroadcast(peekPeer(peerId)),
    isBroadcastGroup: () => false,
    isChannel: (peerId) => memoryPeerModel.isChannel(peekPeer(peerId)),
    isContact: (peerId) => hasFlag(peerId, 'contact'),
    isForum: (peerId) => hasFlag(peerId, 'forum'),
    isMegagroup: (peerId) => hasFlag(peerId, 'megagroup'),
    isMonoforum: () => false,
    isRegularUser: (peerId) => {
      const p = peekPeer(peerId);
      return Boolean(p && p.entityType === MEMORY_ENTITY_TYPES.USER && !p.flags.bot && !p.flags.deleted);
    },
    isSavedDialog: (peerId) => Number(peerId) === store.myId,
    noForwards: (peerId) => hasFlag(peerId, 'noForwards'),
    canPinMessage: (peerId) => memoryPeerModel.isUser(peekPeer(peerId)) || hasFlag(peerId, 'creator'),
    canManageDirectMessages: () => false,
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
    },
    peekIsAnyGroup: (peerId) => memoryPeerModel.isAnyGroup(peekPeer(peerId)),
    peekIsBot: (peerId) => hasFlag(peerId, 'bot'),
    peekIsBotforum: () => false,
    peekIsBroadcast: (peerId) => memoryPeerModel.isBroadcast(peekPeer(peerId)),
    peekIsBroadcastGroup: () => false,
    peekIsChannel: (peerId) => memoryPeerModel.isChannel(peekPeer(peerId)),
    peekIsForum: (peerId) => hasFlag(peerId, 'forum'),
    peekIsMegagroup: (peerId) => hasFlag(peerId, 'megagroup'),
    peekIsMonoforum: () => false,
    peekIsAnonymousSending: () => false,
    peekCanManageBotforumTopics: () => false,
    peekCanManageDirectMessages: () => false
  });
}
