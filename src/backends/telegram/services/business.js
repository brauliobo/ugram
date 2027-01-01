import {createManagerService} from '../transport';

export function toNeutralQuickReply(reply) {
  return {
    shortcutId: reply.shortcut_id,
    shortcut: reply.shortcut,
    topMessageId: reply.top_message,
    count: reply.count
  };
}

function toNeutralQuickReplies(result) {
  return {
    items: result.quick_replies.map(toNeutralQuickReply),
    messages: result.messages
  };
}

export const businessBindings = Object.freeze({
  checkQuickReplyShortcut: ['appBusinessManager', 'checkQuickReplyShortcut'],
  confirmBotConnection: ['appBusinessManager', 'confirmBotConnection'],
  createBusinessChatLink: ['appBusinessManager', 'createBusinessChatLink'],
  createQuickReplyMessage: ['appBusinessManager', 'createQuickReplyMessage'],
  deleteBusinessChatLink: ['appBusinessManager', 'deleteBusinessChatLink'],
  getQuickReplyMessages: ['appBusinessManager', 'getQuickReplyMessages', (shortcutId) => [{shortcutId}], (result) => result.messages],
  deleteQuickReplyMessages: ['appBusinessManager', 'deleteQuickReplyMessages'],
  deleteQuickReplyShortcut: ['appBusinessManager', 'deleteQuickReplyShortcut'],
  disablePeerConnectedBot: ['appBusinessManager', 'disablePeerConnectedBot'],
  editBusinessChatLink: ['appBusinessManager', 'editBusinessChatLink'],
  editQuickReplyShortcut: ['appBusinessManager', 'editQuickReplyShortcut'],
  getBotConnectionReviews: ['appBusinessManager', 'getBotConnectionReviews'],
  getBusinessChatLinks: ['appBusinessManager', 'getBusinessChatLinks'],
  getConnectedBot: ['appBusinessManager', 'getConnectedBot'],
  getQuickReplies: ['appBusinessManager', 'getQuickReplies', undefined, toNeutralQuickReplies],
  rejectBotConnection: ['appBusinessManager', 'rejectBotConnection'],
  reorderQuickReplies: ['appBusinessManager', 'reorderQuickReplies'],
  resolveBusinessChatLink: ['appBusinessManager', 'resolveBusinessChatLink'],
  searchBusinessBots: ['appBusinessManager', 'searchBusinessBots'],
  sendQuickReplyMessages: ['appBusinessManager', 'sendQuickReplyMessages'],
  sendQuickReplyShortcut: ['appBusinessManager', 'sendQuickReplyShortcut'],
  toggleConnectedBotPaused: ['appBusinessManager', 'toggleConnectedBotPaused', ({peerId, paused, expectedBotId}) => [peerId, paused, expectedBotId]],
  updateBusinessAwayMessage: ['appBusinessManager', 'updateBusinessAwayMessage'],
  updateBusinessGreetingMessage: ['appBusinessManager', 'updateBusinessGreetingMessage'],
  updateBusinessIntro: ['appBusinessManager', 'updateBusinessIntro'],
  updateBusinessLocation: ['appBusinessManager', 'updateBusinessLocation'],
  updateBusinessWorkHours: ['appBusinessManager', 'updateBusinessWorkHours'],
  updateConnectedBot: ['appBusinessManager', 'updateConnectedBot']
});

export function createBusinessService(context) {
  return createManagerService(businessBindings, context);
}
