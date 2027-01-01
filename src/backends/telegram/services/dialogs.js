import {createManagerService, requireTelegramProxy, subscribeTelegramMirror} from '../transport';

export const dialogsBindings = Object.freeze({
  canManageTopic: ['dialogsStorage', 'canManageTopic'],
  createDialogFilter: ['filtersStorage', 'createDialogFilter'],
  getAnyDialog: ['dialogsStorage', 'getAnyDialog'],
  getCachedDialogs: ['dialogsStorage', 'getCachedDialogs'],
  getDialogIndex: ['dialogsStorage', 'getDialogIndex'],
  getDialogIndexKeyByFilterId: ['dialogsStorage', 'getDialogIndexKeyByFilterId'],
  getDialogOnly: ['dialogsStorage', 'getDialogOnly'],
  getDialogs: ['dialogsStorage', 'getDialogs'],
  getFilter: ['filtersStorage', 'getFilter'],
  getFolderDialogs: ['dialogsStorage', 'getFolderDialogs'],
  getForumTopic: ['dialogsStorage', 'getForumTopic'],
  getForumTopicById: ['dialogsStorage', 'getForumTopicById'],
  getForumTopicOrReload: ['dialogsStorage', 'getForumTopicOrReload'],
  getNext: ['dialogsStorage', 'getNextDialog', ({currentPeerId, forward, folderId, visiblePeerIds}) => [currentPeerId, forward, folderId, visiblePeerIds]],
  getPinnedOrder: ['dialogsStorage', 'getPinnedOrders'],
  getUnreadDialogs: ['dialogsStorage', 'getUnreadDialogs'],
  indexMyDialog: ['dialogsStorage', 'indexMyDialog'],
  isDialogPinned: ['dialogsStorage', 'isDialogPinned'],
  isDialogsLoaded: ['dialogsStorage', 'isDialogsLoaded'],
  searchFolderDialogs: ['dialogsStorage', 'searchFolderDialogs']
});

export function createDialogsService(context) {
  const service = createManagerService(dialogsBindings, context);
  return Object.assign(service, {
    peekAll: () => requireTelegramProxy('dialogs.peekAll').mirrors.dialogs,
    peek: (peerId) => requireTelegramProxy('dialogs.peek').getDialog(peerId),
    peekDialogLists: () => requireTelegramProxy('dialogs.peekDialogLists').mirrors.dialogLists,
    subscribeDialogLists: (listener) => subscribeTelegramMirror('dialogLists', listener),
    subscribe: (listener) => subscribeTelegramMirror('dialogs', listener)
  });
}
