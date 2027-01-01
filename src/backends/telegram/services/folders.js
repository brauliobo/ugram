import {createManagerService} from '../transport';

export const foldersBindings = Object.freeze({
  getTagsEnabled: ['filtersStorage', 'getTagsEnabled'],
  setTagsEnabled: ['appMessagesManager', 'toggleDialogFilterTags'],
  checkInvite: ['filtersStorage', 'checkChatlistInvite'],
  create: ['filtersStorage', 'createDialogFilter', ({folder, prepend}) => [folder, prepend]],
  deleteInvite: ['filtersStorage', 'deleteExportedInvite'],
  editInvite: ['filtersStorage', 'editExportedInvite', ({folderId, slug, peerIds, title}) => [folderId, slug, peerIds, title]],
  exportInvite: ['filtersStorage', 'exportChatlistInvite'],
  get: ['filtersStorage', 'getFilter'],
  getUpdates: ['filtersStorage', 'getChatlistUpdates'],
  list: ['filtersStorage', 'getDialogFilters'],
  getInvites: ['filtersStorage', 'getExportedInvites'],
  getState: ['dialogsStorage', 'getFolder'],
  getUnreadCount: ['dialogsStorage', 'getFolderUnreadCount'],
  getLeaveSuggestions: ['filtersStorage', 'getLeaveChatlistSuggestions'],
  getSuggested: ['filtersStorage', 'getSuggestedDialogsFilters'],
  dismissUpdates: ['filtersStorage', 'hideChatlistUpdates'],
  isIdAvailable: ['filtersStorage', 'isFilterIdAvailable'],
  joinInvite: ['filtersStorage', 'joinChatlistInvite'],
  joinUpdates: ['filtersStorage', 'joinChatlistUpdates'],
  leave: ['filtersStorage', 'leaveChatlist'],
  markRead: ['dialogsStorage', 'markFolderAsRead'],
  resolveMissingPeers: ['filtersStorage', 'reloadMissingPeerIds'],
  update: ['filtersStorage', 'updateDialogFilter', ({folder, remove, prepend}) => [folder, remove, prepend]],
  reorder: ['filtersStorage', 'updateDialogFiltersOrder'],
  movePeers: ['appMessagesManager', 'editPeerFolders']
});

export function createFoldersService(context) {
  return createManagerService(foldersBindings, context);
}
