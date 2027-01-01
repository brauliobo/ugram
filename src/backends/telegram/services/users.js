import {createManagerService} from '../transport';

export const usersBindings = Object.freeze({
  fetchUsers: ['appUsersManager', 'getApiUsers'],
  getBlocked: ['appUsersManager', 'getBlocked'],
  getSelf: ['appUsersManager', 'getSelf'],
  indexMyself: ['appUsersManager', 'indexMyself'],
  resolveUserRef: ['appUsersManager', 'getUserInput'],
  setBlocked: ['appUsersManager', 'toggleBlock', ({peerId, blocked, blockStories}) => [peerId, blocked, blockStories]],
  updateCachedUserFullStarsAmount: ['appUsersManager', 'updateCachedUserFullStarsAmount'],
  setOnline: ['appUsersManager', 'updateMyOnlineStatus']
});

export function createUsersService(context) {
  return createManagerService(usersBindings, context);
}
