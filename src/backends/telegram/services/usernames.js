import {createManagerService} from '../transport';

export const usernamesBindings = Object.freeze({
  check: ['appUsernamesManager', 'checkUsername'],
  getCollectibleInfo: ['appUsernamesManager', 'getCollectibleInfo'],
  reorder: ['appUsernamesManager', 'reorderUsernames'],
  resolve: ['appUsernamesManager', 'resolveUsername'],
  toggle: ['appUsernamesManager', 'toggleUsername'],
  update: ['appUsernamesManager', 'updateUsername']
});

export function createUsernamesService(context) {
  return createManagerService(usernamesBindings, context);
}
