import {createManagerService, getTelegramProxy, subscribeTelegramMirror} from '../transport';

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
  const service = createManagerService(peersBindings, context);
  return Object.assign(service, {
    peekAllPeers: () => getTelegramProxy()?.mirrors?.peers || {},
    peekCanManageBotforumTopics: (peerId) => Boolean(getTelegramProxy()?.canManageBotforumTopics(peerId)),
    peekCanManageDirectMessages: (peerId) => {
      const proxy = getTelegramProxy();
      return proxy ? proxy.canManageDirectMessages(peerId) : false;
    },
    peekIsAnonymousSending: (peerId) => {
      const proxy = getTelegramProxy();
      if(proxy) {
        return proxy.isAnonymousSending(peerId);
      }
      const isUserPeer = typeof peerId?.isUser === 'function' ? peerId.isUser() : peerId > 0;
      return isUserPeer ? false : undefined;
    },
    peekIsAnyGroup: (peerId) => Boolean(getTelegramProxy()?.isAnyGroup(peerId)),
    peekIsBot: (peerId) => Boolean(getTelegramProxy()?.isBot(peerId)),
    peekIsBotforum: (peerId) => Boolean(getTelegramProxy()?.isBotforum(peerId)),
    peekIsBroadcast: (peerId) => Boolean(getTelegramProxy()?.isBroadcast(peerId)),
    peekIsBroadcastGroup: (peerId) => Boolean(getTelegramProxy()?.isBroadcastGroup(peerId)),
    peekIsChannel: (peerId) => Boolean(getTelegramProxy()?.isChannel(peerId)),
    peekIsForum: (peerId) => Boolean(getTelegramProxy()?.isForum(peerId)),
    peekIsMegagroup: (peerId) => Boolean(getTelegramProxy()?.isMegagroup(peerId)),
    peekIsMonoforum: (peerId) => Boolean(getTelegramProxy()?.isMonoforum(peerId)),
    peekPeer: (peerId) => getTelegramProxy()?.getPeer(peerId),
    subscribePeers: (listener) => subscribeTelegramMirror('peers', listener)
  });
}
