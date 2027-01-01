import {createManagerService} from '../transport';

export const usersBindings = Object.freeze({
  checkUsername: ['appUsersManager', 'checkUsername'],
  fetchUsers: ['appUsersManager', 'getApiUsers'],
  getBlocked: ['appUsersManager', 'getBlocked'],
  getSelf: ['appUsersManager', 'getSelf'],
  getStarsAmount: ['appUsersManager', 'getStarsAmount'],
  indexMyself: ['appUsersManager', 'indexMyself'],
  resolveUserByUsername: ['appUsersManager', 'resolveUserByUsername'],
  resolveUserRef: ['appUsersManager', 'getUserInput'],
  resolveUsername: ['appUsersManager', 'resolveUsername'],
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
