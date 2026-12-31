export const reactionsContract = Object.freeze({
  domain: 'reactions',
  capability: 'reactions',
  methods: Object.freeze([
    'canDeleteParticipantReactions',
    'deleteParticipantReaction',
    'deleteParticipantReactions',
    'getActiveAvailableReactions',
    'getAvailableEffect',
    'getAvailableEffects',
    'getAvailableReactions',
    'getAvailableReactionsByMessage',
    'getMessageReactionsList',
    'getMessagesReactions',
    'getPaidReactionPrivacy',
    'getQuickReaction',
    'getRandomGenericAnimation',
    'getReaction',
    'getRecentReactions',
    'getSavedReactionTags',
    'getTagReactions',
    'isPaidReactionAvailable',
    'reportParticipantReaction',
    'resetAvailableReactions',
    'searchAvailableEffects',
    'sendReaction',
    'setDefaultReaction',
    'togglePaidReactionPrivacy',
    'updateSavedReactionTag'
  ]),
  peeks: Object.freeze([
    'peekAvailableReactions',
    'peekReaction'
  ])
});
