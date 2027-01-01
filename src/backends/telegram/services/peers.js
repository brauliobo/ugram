import {createManagerService, requireTelegramProxy, subscribeTelegramMirror} from '../transport';

export const peersBindings = Object.freeze({
  canManageDirectMessages: ['appPeersManager', 'canManageDirectMessages'],
  get: ['appPeersManager', 'getPeer'],
  resolveFromMessage: ['appPeersManager', 'resolveFromMessage']
});

export function createPeersService(context) {
  const service = createManagerService(peersBindings, context);
  return Object.assign(service, {
    peek: (peerId) => requireTelegramProxy('peers.peek', context).getPeer(peerId),
    peekAll: () => requireTelegramProxy('peers.peekAll', context).mirrors.peers,
    subscribe: (listener) => subscribeTelegramMirror('peers', listener, context)
  });
}
