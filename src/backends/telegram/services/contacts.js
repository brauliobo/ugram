import {createManagerService} from '../transport';

export const contactsBindings = Object.freeze({
  getMentions: ['appProfileManager', 'getMentions', ({peerId, query, threadId, global, includeGuestBots}) => [
    peerId.isUser() ? 0 : peerId.toChatId(), query, threadId, global, includeGuestBots
  ]],
  add: ['appUsersManager', 'addContact', ({peerId, firstName, lastName, phone, sharePhone}) => [peerId, firstName, lastName, phone, sharePhone]],
  clearRecentSearch: ['appUsersManager', 'clearRecentSearch'],
  exportToken: ['appUsersManager', 'exportContactToken'],
  getCommonChats: ['appUsersManager', 'getCommonChats', ({peerId, limit, cursor}) => [peerId.toUserId(), limit, cursor]],
  getTopPeers: ['appUsersManager', 'getTopPeers'],
  import: ['appUsersManager', 'importContact', ({firstName, lastName, phone}) => [firstName, lastName, phone]],
  list: ['appUsersManager', 'listContacts'],
  listIds: ['appUsersManager', 'getContactsPeerIds', ({query, includeSaved, sortBy, limit} = {}) => [query, includeSaved, sortBy, limit]],
  pushRecentSearch: ['appUsersManager', 'pushRecentSearch'],
  remove: ['appUsersManager', 'deleteContacts', (peerIds = []) => [peerIds.map((id) => id.toUserId())]],
  resolvePhone: ['appUsersManager', 'resolvePhone'],
  search: ['appUsersManager', 'searchContacts']
});

export function createContactsService(context) {
  return createManagerService(contactsBindings, context);
}
