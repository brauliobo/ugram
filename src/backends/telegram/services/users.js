import {createManagerService} from '../transport';

export const usersBindings = Object.freeze({
  canEdit: ['appUsersManager', 'canEdit'],
  checkUsername: ['appUsersManager', 'checkUsername'],
  fetchUsers: ['appUsersManager', 'getApiUsers'],
  getBlocked: ['appUsersManager', 'getBlocked'],
  getSelf: ['appUsersManager', 'getSelf'],
  getStarsAmount: ['appUsersManager', 'getStarsAmount'],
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
  return createManagerService(usersBindings, context);
}
