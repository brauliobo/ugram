import {createManagerService, requireTelegramProxy, subscribeTelegramMirror} from '../transport';

export const peersBindings = Object.freeze({
  canManageDirectMessages: ['appPeersManager', 'canManageDirectMessages'],
  canPinMessage: ['appPeersManager', 'canPinMessage'],
  get: ['appPeersManager', 'getPeer'],
  getDeleteButtonText: ['appPeersManager', 'getDeleteButtonText'],
  getDialogType: ['appPeersManager', 'getDialogType'],
  getPeer: ['appPeersManager', 'getPeer'],
  getPeerId: ['appPeersManager', 'getPeerId'],
  getPeerPhoto: ['appPeersManager', 'getPeerPhoto'],
  getPeerString: ['appPeersManager', 'getPeerString'],
  getPeerUsername: ['appPeersManager', 'getPeerUsername'],
  getStarsAmount: ['appPeersManager', 'getStarsAmount'],
  isAnyGroup: ['appPeersManager', 'isAnyGroup'],
  isBot: ['appPeersManager', 'isBot'],
  isBotforum: ['appPeersManager', 'isBotforum'],
  isBroadcast: ['appPeersManager', 'isBroadcast'],
  isBroadcastGroup: ['appPeersManager', 'isBroadcastGroup'],
  isChannel: ['appPeersManager', 'isChannel'],
  isContact: ['appPeersManager', 'isContact'],
  isForum: ['appPeersManager', 'isForum'],
  isMegagroup: ['appPeersManager', 'isMegagroup'],
  isMonoforum: ['appPeersManager', 'isMonoforum'],
  isRegularUser: ['appPeersManager', 'isRegularUser'],
  isSavedDialog: ['appPeersManager', 'isSavedDialog'],
  noForwards: ['appPeersManager', 'noForwards'],
  resolveFromMessage: ['appPeersManager', 'resolveFromMessage'],
  resolveOutputPeer: ['appPeersManager', 'getOutputPeer'],
  resolvePeerRef: ['appPeersManager', 'getInputPeerById']
});

export function createPeersService(context) {
  const service = createManagerService(peersBindings, context);
  return Object.assign(service, {
    peek: (peerId) => requireTelegramProxy('peers.peek').getPeer(peerId),
    peekAll: () => requireTelegramProxy('peers.peekAll').mirrors.peers,
    peekCanManageBotforumTopics: (peerId) => requireTelegramProxy('peers.peekCanManageBotforumTopics').canManageBotforumTopics(peerId),
    peekCanManageDirectMessages: (peerId) => requireTelegramProxy('peers.peekCanManageDirectMessages').canManageDirectMessages(peerId),
    peekIsAnonymousSending: (peerId) => requireTelegramProxy('peers.peekIsAnonymousSending').isAnonymousSending(peerId),
    peekIsAnyGroup: (peerId) => requireTelegramProxy('peers.peekIsAnyGroup').isAnyGroup(peerId),
    peekIsBot: (peerId) => requireTelegramProxy('peers.peekIsBot').isBot(peerId),
    peekIsBotforum: (peerId) => requireTelegramProxy('peers.peekIsBotforum').isBotforum(peerId),
    peekIsBroadcast: (peerId) => requireTelegramProxy('peers.peekIsBroadcast').isBroadcast(peerId),
    peekIsBroadcastGroup: (peerId) => requireTelegramProxy('peers.peekIsBroadcastGroup').isBroadcastGroup(peerId),
    peekIsChannel: (peerId) => requireTelegramProxy('peers.peekIsChannel').isChannel(peerId),
    peekIsForum: (peerId) => requireTelegramProxy('peers.peekIsForum').isForum(peerId),
    peekIsMegagroup: (peerId) => requireTelegramProxy('peers.peekIsMegagroup').isMegagroup(peerId),
    peekIsMonoforum: (peerId) => requireTelegramProxy('peers.peekIsMonoforum').isMonoforum(peerId),
    peekPeer: (peerId) => requireTelegramProxy('peers.peekPeer').getPeer(peerId),
    subscribe: (listener) => subscribeTelegramMirror('peers', listener)
  });
}
