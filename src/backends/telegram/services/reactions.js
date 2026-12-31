import {createManagerService} from '../transport';

export const reactionsBindings = Object.freeze({
  canDeleteParticipantReactions: ['appReactionsManager', 'canDeleteParticipantReactions'],
  deleteParticipantReaction: ['appReactionsManager', 'deleteParticipantReaction'],
  deleteParticipantReactions: ['appReactionsManager', 'deleteParticipantReactions'],
  getActiveAvailableReactions: ['appReactionsManager', 'getActiveAvailableReactions'],
  getAvailableEffect: ['appReactionsManager', 'getAvailableEffect'],
  getAvailableEffects: ['appReactionsManager', 'getAvailableEffects'],
  getAvailableReactions: ['appReactionsManager', 'getAvailableReactions'],
  getAvailableReactionsByMessage: ['appReactionsManager', 'getAvailableReactionsByMessage'],
  getMessageReactionsList: ['appReactionsManager', 'getMessageReactionsList'],
  getMessagesReactions: ['appReactionsManager', 'getMessagesReactions'],
  getPaidReactionPrivacy: ['appReactionsManager', 'getPaidReactionPrivacy'],
  getQuickReaction: ['appReactionsManager', 'getQuickReaction'],
  getRandomGenericAnimation: ['appReactionsManager', 'getRandomGenericAnimation'],
  getReaction: ['appReactionsManager', 'getReaction'],
  getRecentReactions: ['appReactionsManager', 'getRecentReactions'],
  getSavedReactionTags: ['appReactionsManager', 'getSavedReactionTags'],
  getTagReactions: ['appReactionsManager', 'getTagReactions'],
  isPaidReactionAvailable: ['appReactionsManager', 'isPaidReactionAvailable'],
  reportParticipantReaction: ['appReactionsManager', 'reportParticipantReaction'],
  resetAvailableReactions: ['appReactionsManager', 'resetAvailableReactions'],
  searchAvailableEffects: ['appReactionsManager', 'searchAvailableEffects'],
  sendReaction: ['appReactionsManager', 'sendReaction'],
  togglePaidReactionPrivacy: ['appReactionsManager', 'togglePaidReactionPrivacy'],
  updateSavedReactionTag: ['appReactionsManager', 'updateSavedReactionTag']
});

export function createReactionsService(context) {
  return createManagerService(reactionsBindings, context);
}
