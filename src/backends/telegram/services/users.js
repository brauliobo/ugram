import {createManagerService, requireTelegramProxy} from '../transport';

export const usersBindings = Object.freeze({
  addContact: ['appUsersManager', 'addContact'],
  canEdit: ['appUsersManager', 'canEdit'],
  checkUsername: ['appUsersManager', 'checkUsername'],
  clearRecentSearch: ['appUsersManager', 'clearRecentSearch'],
  deleteContacts: ['appUsersManager', 'deleteContacts'],
  exportContactToken: ['appUsersManager', 'exportContactToken'],
  fetchUsers: ['appUsersManager', 'getApiUsers'],
  getBlocked: ['appUsersManager', 'getBlocked'],
  getCollectibleInfo: ['appUsernamesManager', 'getCollectibleInfo'],
  getCommonChats: ['appUsersManager', 'getCommonChats'],
  getContacts: ['appUsersManager', 'getContacts'],
  getContactsPeerIds: ['appUsersManager', 'getContactsPeerIds'],
  getDefaultEmojiStatuses: ['appUsersManager', 'getDefaultEmojiStatuses'],
  getPaidMessagesRevenue: ['appUsersManager', 'getPaidMessagesRevenue'],
  getRecentEmojiStatuses: ['appUsersManager', 'getRecentEmojiStatuses'],
  getRequirementToContact: ['appUsersManager', 'getRequirementToContact'],
  getSelf: ['appUsersManager', 'getSelf'],
  getStarsAmount: ['appUsersManager', 'getStarsAmount'],
  getTopPeers: ['appUsersManager', 'getTopPeers'],
  getUser: ['appUsersManager', 'getUser'],
  getUserStatus: ['appUsersManager', 'getUserStatus'],
  getUserStatusForSort: ['appUsersManager', 'getUserStatusForSort'],
  hasUser: ['appUsersManager', 'hasUser'],
  importContact: ['appUsersManager', 'importContact'],
  indexMyself: ['appUsersManager', 'indexMyself'],
  isBot: ['appUsersManager', 'isBot'],
  isBotforum: ['appUsersManager', 'isBotforum'],
  isContact: ['appUsersManager', 'isContact'],
  isNonContactUser: ['appUsersManager', 'isNonContactUser'],
  isRegularUser: ['appUsersManager', 'isRegularUser'],
  isUserOnlineVisible: ['appUsersManager', 'isUserOnlineVisible'],
  pushRecentSearch: ['appUsersManager', 'pushRecentSearch'],
  reorderUsernames: ['appUsernamesManager', 'reorderUsernames'],
  resolvePhone: ['appUsersManager', 'resolvePhone'],
  resolveUserByUsername: ['appUsersManager', 'resolveUserByUsername'],
  resolveUserRef: ['appUsersManager', 'getUserInput'],
  resolveUsername: ['appUsersManager', 'resolveUsername'],
  searchContacts: ['appUsersManager', 'searchContacts'],
  testSelfSearch: ['appUsersManager', 'testSelfSearch'],
  toggleBlock: ['appUsersManager', 'toggleBlock'],
  toggleNoPaidMessagesException: ['appUsersManager', 'toggleNoPaidMessagesException'],
  toggleUsername: ['appUsernamesManager', 'toggleUsername'],
  updateCachedUserFullStarsAmount: ['appUsersManager', 'updateCachedUserFullStarsAmount'],
  updateEmojiStatus: ['appUsersManager', 'updateEmojiStatus'],
  updateMyOnlineStatus: ['appUsersManager', 'updateMyOnlineStatus'],
  updateUsername: ['appUsersManager', 'updateUsername']
});

export function createUsersService(context) {
  const service = createManagerService(usersBindings, context);
  service.peekUser = (userId) => requireTelegramProxy('users.peekUser').getUser(userId);
  return service;
}
