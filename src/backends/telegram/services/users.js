import {createManagerService} from '../transport';

export const usersBindings = Object.freeze({
  fetchUsers: ['appUsersManager', 'getApiUsers'],
  getBlocked: ['appUsersManager', 'getBlocked'],
  getSelf: ['appUsersManager', 'getSelf'],
  getStarsAmount: ['appUsersManager', 'getStarsAmount'],
  indexMyself: ['appUsersManager', 'indexMyself'],
  resolveUserRef: ['appUsersManager', 'getUserInput'],
  setBlocked: ['appUsersManager', 'toggleBlock', ({peerId, blocked, blockStories}) => [peerId, blocked, blockStories]],
  toggleNoPaidMessagesException: ['appUsersManager', 'toggleNoPaidMessagesException'],
  updateCachedUserFullStarsAmount: ['appUsersManager', 'updateCachedUserFullStarsAmount'],
  updateEmojiStatus: ['appUsersManager', 'updateEmojiStatus'],
  setOnline: ['appUsersManager', 'updateMyOnlineStatus']
});

export function createUsersService(context) {
  return createManagerService(usersBindings, context);
}
