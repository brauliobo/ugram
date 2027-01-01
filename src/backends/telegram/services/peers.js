import {createManagerService, requireTelegramProxy, subscribeTelegramMirror} from '../transport';

export const peersBindings = Object.freeze({
  get: ['appPeersManager', 'getPeer'],
  getPeer: ['appPeersManager', 'getPeer'],
  getPeerString: ['appPeersManager', 'getPeerString'],
  getStarsAmount: ['appPeersManager', 'getStarsAmount'],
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
