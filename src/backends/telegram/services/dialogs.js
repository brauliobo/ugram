import {createManagerService, getTelegramProxy, subscribeTelegramMirror} from '../transport';

export const dialogsBindings = Object.freeze({
  canManageTopic: ['dialogsStorage', 'canManageTopic'],
  checkChatlistInvite: ['filtersStorage', 'checkChatlistInvite'],
  createDialogFilter: ['filtersStorage', 'createDialogFilter'],
  deleteExportedInvite: ['filtersStorage', 'deleteExportedInvite'],
  editExportedInvite: ['filtersStorage', 'editExportedInvite'],
  exportChatlistInvite: ['filtersStorage', 'exportChatlistInvite'],
  getAnyDialog: ['dialogsStorage', 'getAnyDialog'],
  getCachedDialogs: ['dialogsStorage', 'getCachedDialogs'],
  getChatlistUpdates: ['filtersStorage', 'getChatlistUpdates'],
  getDialogFilters: ['filtersStorage', 'getDialogFilters'],
  getDialogIndex: ['dialogsStorage', 'getDialogIndex'],
  getDialogIndexKeyByFilterId: ['dialogsStorage', 'getDialogIndexKeyByFilterId'],
  getDialogOnly: ['dialogsStorage', 'getDialogOnly'],
  getDialogs: ['dialogsStorage', 'getDialogs'],
  getExportedInvites: ['filtersStorage', 'getExportedInvites'],
  getFilter: ['filtersStorage', 'getFilter'],
  getFolder: ['dialogsStorage', 'getFolder'],
  getFolderDialogs: ['dialogsStorage', 'getFolderDialogs'],
  getFolderUnreadCount: ['dialogsStorage', 'getFolderUnreadCount'],
  getForumTopic: ['dialogsStorage', 'getForumTopic'],
  getForumTopicById: ['dialogsStorage', 'getForumTopicById'],
  getForumTopicOrReload: ['dialogsStorage', 'getForumTopicOrReload'],
  getForumUnreadCount: ['dialogsStorage', 'getForumUnreadCount'],
  getLeaveChatlistSuggestions: ['filtersStorage', 'getLeaveChatlistSuggestions'],
  getMonoforumDialogByParent: ['monoforumDialogsStorage', 'getDialogByParent'],
  getMonoforumDialogs: ['monoforumDialogsStorage', 'getDialogs'],
  getNextDialog: ['dialogsStorage', 'getNextDialog'],
  getPinnedOrders: ['dialogsStorage', 'getPinnedOrders'],
  getSuggestedDialogsFilters: ['filtersStorage', 'getSuggestedDialogsFilters'],
  getUnreadDialogs: ['dialogsStorage', 'getUnreadDialogs'],
  hideChatlistUpdates: ['filtersStorage', 'hideChatlistUpdates'],
  indexMyDialog: ['dialogsStorage', 'indexMyDialog'],
  isDialogPinned: ['dialogsStorage', 'isDialogPinned'],
  isDialogsLoaded: ['dialogsStorage', 'isDialogsLoaded'],
  isFilterIdAvailable: ['filtersStorage', 'isFilterIdAvailable'],
  joinChatlistInvite: ['filtersStorage', 'joinChatlistInvite'],
  joinChatlistUpdates: ['filtersStorage', 'joinChatlistUpdates'],
  leaveChatlist: ['filtersStorage', 'leaveChatlist'],
  markFolderAsRead: ['dialogsStorage', 'markFolderAsRead'],
  reloadMissingPeerIds: ['filtersStorage', 'reloadMissingPeerIds'],
  searchFolderDialogs: ['dialogsStorage', 'searchFolderDialogs'],
  toggleSuggestedPostApproval: ['monoforumDialogsStorage', 'toggleSuggestedPostApproval'],
  updateDialogFilter: ['filtersStorage', 'updateDialogFilter'],
  updateDialogFiltersOrder: ['filtersStorage', 'updateDialogFiltersOrder']
});

const EMPTY_DIALOG_LISTS = Object.freeze({monoforum: Object.freeze({}), saved: Object.freeze({}), topics: Object.freeze({})});

export function createDialogsService(context) {
  const service = createManagerService(dialogsBindings, context);
  return Object.assign(service, {
    peekAllDialogs: () => getTelegramProxy()?.mirrors?.dialogs || {},
    peekDialog: (peerId) => getTelegramProxy()?.getDialog(peerId),
    peekDialogLists: () => getTelegramProxy()?.mirrors?.dialogLists || EMPTY_DIALOG_LISTS,
    peekForumTopic: (peerId, id) => getTelegramProxy()?.getForumTopic(peerId, id),
    subscribeDialogLists: (listener) => subscribeTelegramMirror('dialogLists', listener),
    subscribeDialogs: (listener) => subscribeTelegramMirror('dialogs', listener)
  });
}
