import {createManagerService} from '../transport';

export const secretChatsBindings = Object.freeze({
  getChat: ['appSecretChatsManager', 'getChat'],
  start: ['appSecretChatsManager', 'start'],
  accept: ['appSecretChatsManager', 'accept'],
  send: ['appSecretChatsManager', 'send'],
  markRead: ['appSecretChatsManager', 'markRead'],
  setTyping: ['appSecretChatsManager', 'setTyping'],
  remove: ['appSecretChatsManager', 'remove']
});

export function createSecretChatsService(context) {
  return createManagerService(secretChatsBindings, context);
}
