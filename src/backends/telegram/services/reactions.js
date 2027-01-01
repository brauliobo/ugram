import {createManagerService, requireTelegramProxy} from '../transport';
import reactionModel from '../model/reaction';

function toNeutralAvailableReactions(result) {
  if(!result) {
    return result;
  }
  const {type, ...rest} = result;
  return {
    ...rest,
    kind: reactionModel.chatReactionsKind(type ? {_: type} : undefined)
  };
}

export const reactionsBindings = Object.freeze({
  canDeleteParticipantReactions: ['appReactionsManager', 'canDeleteParticipantReactions'],
  deleteParticipantReaction: ['appReactionsManager', 'deleteParticipantReaction'],
  deleteParticipantReactions: ['appReactionsManager', 'deleteParticipantReactions'],
  getActiveAvailableReactions: ['appReactionsManager', 'getActiveAvailableReactions'],
  getAvailableEffect: ['appReactionsManager', 'getAvailableEffect'],
  getAvailableEffects: ['appReactionsManager', 'getAvailableEffects'],
  getAvailableReactions: ['appReactionsManager', 'getAvailableReactions'],
  getAvailableReactionsByMessage: ['appReactionsManager', 'getAvailableReactionsByMessage', undefined, toNeutralAvailableReactions],
  getMessageReactionsList: ['appReactionsManager', 'getMessageReactionsList'],
  getMessagesReactions: ['appReactionsManager', 'getMessagesReactions'],
  getPaidPrivacy: ['appReactionsManager', 'getPaidReactionPrivacy'],
  getQuickReaction: ['appReactionsManager', 'getQuickReaction'],
  getRandomGenericAnimation: ['appReactionsManager', 'getRandomGenericAnimation'],
  getReaction: ['appReactionsManager', 'getReaction'],
  getRecentReactions: ['appReactionsManager', 'getRecentReactions'],
  getSavedTags: ['appReactionsManager', 'getSavedReactionTags'],
  getTagReactions: ['appReactionsManager', 'getTagReactions'],
  isPaidAvailable: ['appReactionsManager', 'isPaidReactionAvailable'],
  previewPaid: ['appReactionsManager', 'previewPaid'],
  reportParticipantReaction: ['appReactionsManager', 'reportParticipantReaction'],
  resetAvailableReactions: ['appReactionsManager', 'resetAvailableReactions'],
  searchAvailableEffects: ['appReactionsManager', 'searchAvailableEffects'],
  sendReaction: ['appReactionsManager', 'sendReaction'],
  setDefaultReaction: ['appReactionsManager', 'setDefaultReaction'],
  setPaidPrivacy: ['appReactionsManager', 'togglePaidReactionPrivacy', ({peerId, messageId, sendAsPeerId}) => [peerId, messageId, sendAsPeerId]],
  updateSavedTag: ['appReactionsManager', 'updateSavedReactionTag']
});

export function createReactionsService(context) {
  const service = createManagerService(reactionsBindings, context);
  return Object.assign(service, {
    peekAvailableReactions: () => requireTelegramProxy('reactions.peekAvailableReactions').getAvailableReactions(),
    peekReaction: (reaction) => requireTelegramProxy('reactions.peekReaction').getReaction(reaction)
  });
}
