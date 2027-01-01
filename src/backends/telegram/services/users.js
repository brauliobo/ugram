import {createManagerService} from '../transport';

export const usersBindings = Object.freeze({
  getBlocked: ['appUsersManager', 'getBlocked', ({cursor, limit}) => [cursor, limit]],
  getSelf: ['appUsersManager', 'getSelf'],
  setBlocked: ['appUsersManager', 'toggleBlock', ({peerId, blocked, blockStories}) => [peerId, blocked, blockStories]],
  setOnline: ['appUsersManager', 'updateMyOnlineStatus', (online) => [!online]]
});

export function createUsersService(context) {
  return createManagerService(usersBindings, context);
}
