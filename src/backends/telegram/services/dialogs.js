import {createManagerService, requireTelegramProxy, subscribeTelegramMirror} from '../transport';

export const dialogsBindings = Object.freeze({
  movePin: ['appMessagesManager', 'movePinnedDialog'],
  get: ['dialogsStorage', 'getAnyDialog', ({peerId, threadId} = {}) => [peerId, threadId]],
  list: ['dialogsStorage', 'list'],
  setMute: ['appMessagesManager', 'setMute'],
  setPinned: ['appMessagesManager', 'setPinned'],
  setUnreadMark: ['appMessagesManager', 'setUnreadMark'],
  getNext: ['dialogsStorage', 'getNextDialog', ({currentPeerId, forward, folderId, visiblePeerIds}) => [currentPeerId, forward, folderId, visiblePeerIds]],
  getPinnedOrder: ['dialogsStorage', 'getPinnedOrders']
});

export function createDialogsService(context) {
  const service = createManagerService(dialogsBindings, context);
  return Object.assign(service, {
    peekAll: () => requireTelegramProxy('dialogs.peekAll', context).mirrors.dialogs,
    peek: (peerId) => requireTelegramProxy('dialogs.peek', context).getDialog(peerId),
    subscribe: (listener) => subscribeTelegramMirror('dialogs', listener, context)
  });
}
