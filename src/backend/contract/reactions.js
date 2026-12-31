export const reactionsContract = Object.freeze({
  domain: 'reactions',
  capability: 'reactions',
  methods: Object.freeze([
    'canDeleteParticipantReactions',
    'deleteParticipantReaction',
    'deleteParticipantReactions',
    'getAvailableEffect',
    'getAvailableEffects',
    'getAvailableReactions',
    'getAvailableReactionsByMessage',
    'getMessageReactionsList',
    'getMessagesReactions',
    'getPaidReactionPrivacy',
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
    'togglePaidReactionPrivacy',
    'updateSavedReactionTag'
  ])
});
