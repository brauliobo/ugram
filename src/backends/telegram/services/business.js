import {createManagerService} from '../transport';

export const businessBindings = Object.freeze({
  confirmBotConnection: ['appBusinessManager', 'confirmBotConnection'],
  disablePeerConnectedBot: ['appBusinessManager', 'disablePeerConnectedBot'],
  getBotConnectionReviews: ['appBusinessManager', 'getBotConnectionReviews'],
  getConnectedBot: ['appBusinessManager', 'getConnectedBot'],
  rejectBotConnection: ['appBusinessManager', 'rejectBotConnection'],
  resolveBusinessChatLink: ['appBusinessManager', 'resolveBusinessChatLink'],
  searchBusinessBots: ['appBusinessManager', 'searchBusinessBots'],
  toggleConnectedBotPaused: ['appBusinessManager', 'toggleConnectedBotPaused'],
  updateConnectedBot: ['appBusinessManager', 'updateConnectedBot']
});

export function createBusinessService(context) {
  return createManagerService(businessBindings, context);
}
