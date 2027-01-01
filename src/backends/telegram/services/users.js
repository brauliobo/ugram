import {createManagerService, requireTelegramProxy} from '../transport';

export const usersBindings = Object.freeze({
  canEdit: ['appUsersManager', 'canEdit'],
  checkUsername: ['appUsersManager', 'checkUsername'],
  deleteContacts: ['appUsersManager', 'deleteContacts'],
  fetchUsers: ['appUsersManager', 'getApiUsers'],
  getBlocked: ['appUsersManager', 'getBlocked'],
  getContacts: ['appUsersManager', 'getContacts'],
  getContactsPeerIds: ['appUsersManager', 'getContactsPeerIds'],
  getSelf: ['appUsersManager', 'getSelf'],
  getStarsAmount: ['appUsersManager', 'getStarsAmount'],
  getUser: ['appUsersManager', 'getUser'],
  getUserStatus: ['appUsersManager', 'getUserStatus'],
  getUserStatusForSort: ['appUsersManager', 'getUserStatusForSort'],
  hasUser: ['appUsersManager', 'hasUser'],
  indexMyself: ['appUsersManager', 'indexMyself'],
  isBot: ['appUsersManager', 'isBot'],
  isBotforum: ['appUsersManager', 'isBotforum'],
  isContact: ['appUsersManager', 'isContact'],
  isNonContactUser: ['appUsersManager', 'isNonContactUser'],
  isRegularUser: ['appUsersManager', 'isRegularUser'],
  isUserOnlineVisible: ['appUsersManager', 'isUserOnlineVisible'],
  resolveUserByUsername: ['appUsersManager', 'resolveUserByUsername'],
  resolveUserRef: ['appUsersManager', 'getUserInput'],
  resolveUsername: ['appUsersManager', 'resolveUsername'],
  testSelfSearch: ['appUsersManager', 'testSelfSearch'],
  setBlocked: ['appUsersManager', 'toggleBlock', ({peerId, blocked, blockStories}) => [peerId, blocked, blockStories]],
  toggleNoPaidMessagesException: ['appUsersManager', 'toggleNoPaidMessagesException'],
  updateCachedUserFullStarsAmount: ['appUsersManager', 'updateCachedUserFullStarsAmount'],
  updateEmojiStatus: ['appUsersManager', 'updateEmojiStatus'],
  setOnline: ['appUsersManager', 'updateMyOnlineStatus'],
  updateUsername: ['appUsersManager', 'updateUsername']
});

export function createUsersService(context) {
  const service = createManagerService(usersBindings, context);
  service.peekUser = (userId) => requireTelegramProxy('users.peekUser').getUser(userId);
  return service;
}
