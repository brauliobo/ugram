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
    peekPeer: (peerId) => requireTelegramProxy('peers.peekPeer').getPeer(peerId),
    subscribe: (listener) => subscribeTelegramMirror('peers', listener)
  });
}
