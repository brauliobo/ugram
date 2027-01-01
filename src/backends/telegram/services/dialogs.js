import {createManagerService, requireTelegramProxy, subscribeTelegramMirror} from '../transport';

export const dialogsBindings = Object.freeze({
  get: ['dialogsStorage', 'getAnyDialog', ({peerId, threadId} = {}) => [peerId, threadId]],
  list: ['dialogsStorage', 'list'],
  getNext: ['dialogsStorage', 'getNextDialog', ({currentPeerId, forward, folderId, visiblePeerIds}) => [currentPeerId, forward, folderId, visiblePeerIds]],
  getPinnedOrder: ['dialogsStorage', 'getPinnedOrders']
});

export function createDialogsService(context) {
  const service = createManagerService(dialogsBindings, context);
  return Object.assign(service, {
    peekAll: () => requireTelegramProxy('dialogs.peekAll').mirrors.dialogs,
    peek: (peerId) => requireTelegramProxy('dialogs.peek').getDialog(peerId),
    subscribe: (listener) => subscribeTelegramMirror('dialogs', listener)
  });
}
