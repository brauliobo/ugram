import {createManagerService, requireTelegramProxy} from '../transport';

export const reactionsBindings = Object.freeze({
  canDeleteParticipantReactions: ['appReactionsManager', 'canDeleteParticipantReactions'],
  cancelPaid: ['appReactionsManager', 'cancelPaid'],
  commitPaid: ['appReactionsManager', 'commitPaid'],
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
  setDefaultReaction: ['appReactionsManager', 'setDefaultReaction'],
  stagePaid: ['appReactionsManager', 'stagePaid'],
  togglePaidReactionPrivacy: ['appReactionsManager', 'togglePaidReactionPrivacy'],
  updateSavedReactionTag: ['appReactionsManager', 'updateSavedReactionTag']
});

export function createReactionsService(context) {
  const service = createManagerService(reactionsBindings, context);
  return Object.assign(service, {
    peekAvailableReactions: () => requireTelegramProxy('reactions.peekAvailableReactions').getAvailableReactions(),
    peekReaction: (reaction) => requireTelegramProxy('reactions.peekReaction').getReaction(reaction)
  });
}
