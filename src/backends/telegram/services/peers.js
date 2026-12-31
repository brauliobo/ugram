import {createManagerService} from '../transport';

export const peersBindings = Object.freeze({
  canManageDirectMessages: ['appPeersManager', 'canManageDirectMessages'],
  canPinMessage: ['appPeersManager', 'canPinMessage'],
  getDeleteButtonText: ['appPeersManager', 'getDeleteButtonText'],
  getDialogType: ['appPeersManager', 'getDialogType'],
  getPeer: ['appPeersManager', 'getPeer'],
  getPeerId: ['appPeersManager', 'getPeerId'],
  getPeerMigratedTo: ['appPeersManager', 'getPeerMigratedTo'],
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
  resolveOutputPeer: ['appPeersManager', 'getOutputPeer'],
  resolvePeerRef: ['appPeersManager', 'getInputPeerById']
});

export function createPeersService(context) {
  return createManagerService(peersBindings, context);
}
