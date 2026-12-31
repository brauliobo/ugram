import {defineDomainContract, command, peek, query} from './declare';

export const reactionsContract = defineDomainContract({
  domain: 'reactions',
  methods: {
    canDeleteParticipantReactions: query({feature: 'reactions'}),
    cancelPaid: command({feature: 'reactions'}),
    commitPaid: command({feature: 'reactions'}),
    deleteParticipantReaction: command({feature: 'reactions'}),
    deleteParticipantReactions: command({feature: 'reactions'}),
    getActiveAvailableReactions: query({feature: 'reactions'}),
    getAvailableEffect: query({feature: 'reactions'}),
    getAvailableEffects: query({feature: 'reactions'}),
    getAvailableReactions: query({feature: 'reactions'}),
    getAvailableReactionsByMessage: query({feature: 'reactions'}),
    getMessageReactionsList: query({feature: 'reactions'}),
    getMessagesReactions: query({feature: 'reactions'}),
    getPaidReactionPrivacy: query({feature: 'reactions'}),
    getQuickReaction: query({feature: 'reactions'}),
    getRandomGenericAnimation: query({feature: 'reactions'}),
    getReaction: query({feature: 'reactions'}),
    getRecentReactions: query({feature: 'reactions'}),
    getSavedReactionTags: query({feature: 'reactions'}),
    getTagReactions: query({feature: 'reactions'}),
    isPaidReactionAvailable: query({feature: 'reactions'}),
    peekAvailableReactions: peek({feature: 'reactions'}),
    peekReaction: peek({feature: 'reactions'}),
    reportParticipantReaction: command({feature: 'reactions'}),
    resetAvailableReactions: command({feature: 'reactions'}),
    searchAvailableEffects: query({feature: 'reactions'}),
    sendReaction: command({feature: 'reactions'}),
    setDefaultReaction: command({feature: 'reactions'}),
    stagePaid: command({feature: 'reactions'}),
    togglePaidReactionPrivacy: command({feature: 'reactions'}),
    updateSavedReactionTag: command({feature: 'reactions'})
  }
});
