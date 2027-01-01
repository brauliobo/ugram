import {TopPeerCategory} from '@backend/model/kinds';
import {createManagerService} from '../transport';

const topPeerFlags = new Map([
  [TopPeerCategory.APPS, 'bots_app'],
  [TopPeerCategory.PEOPLE, 'correspondents']
]);

function topPeerArgs(category) {
  if(!topPeerFlags.has(category)) throw new TypeError('Unknown top peer category');
  return [topPeerFlags.get(category)];
}

export const contactsBindings = Object.freeze({
  getCloseFriends: ['appUsersManager', 'getCloseFriends'],
  setCloseFriends: ['appUsersManager', 'editCloseFriends', (ids) => [ids.map((id) => id.toUserId())]],
  sharePhone: ['appUsersManager', 'acceptContact', (peerId) => [peerId.toUserId()]],
  resolveToken: ['appUsersManager', 'importContactToken'],
  getMentions: ['appProfileManager', 'getMentions', ({peerId, query, threadId, global, includeGuestBots}) => [
    peerId.isUser() ? 0 : peerId.toChatId(), query, threadId, global, includeGuestBots
  ]],
  add: ['appUsersManager', 'addContact', ({peerId, firstName, lastName, phone, sharePhone}) => [peerId, firstName, lastName, phone, sharePhone]],
  clearRecentSearch: ['appUsersManager', 'clearRecentSearch'],
  exportToken: ['appUsersManager', 'exportContactToken'],
  getCommonChats: ['appUsersManager', 'getCommonChats', ({peerId, limit, cursor}) => [peerId.toUserId(), limit, cursor]],
  getTopPeers: ['appUsersManager', 'getTopPeers', topPeerArgs],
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
