import {createManagerService} from '../transport';

export const usernamesBindings = Object.freeze({
  getCollectibleInfo: ['appUsernamesManager', 'getCollectibleInfo'],
  reorder: ['appUsernamesManager', 'reorderUsernames'],
  toggle: ['appUsernamesManager', 'toggleUsername']
});

export function createUsernamesService(context) {
  return createManagerService(usernamesBindings, context);
}
