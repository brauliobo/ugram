import {defineDomainContract, command, peek, query} from './declare';

export const reactionsContract = defineDomainContract({
  domain: 'reactions',
  methods: {
    canDeleteParticipantReactions: query({feature: 'reactions'}),
    deleteParticipantReaction: command({feature: 'reactions'}),
    deleteParticipantReactions: command({feature: 'reactions'}),
    getActiveAvailableReactions: query({feature: 'reactions'}),
    getAvailableEffect: query({feature: 'reactions.effects'}),
    getAvailableEffects: query({feature: 'reactions.effects'}),
    getAvailableReactions: query({feature: 'reactions'}),
    getAvailableReactionsByMessage: query({feature: 'reactions'}),
    getMessageReactionsList: query({feature: 'reactions'}),
    getMessagesReactions: query({feature: 'reactions'}),
    getPaidPrivacy: query({feature: 'reactions.paid'}),
    getQuickReaction: query({feature: 'reactions'}),
    getRandomGenericAnimation: query({feature: 'reactions.effects'}),
    getReaction: query({feature: 'reactions'}),
    getRecentReactions: query({feature: 'reactions'}),
    getSavedTags: query({feature: 'reactions.savedTags'}),
    getTagReactions: query({feature: 'reactions.savedTags'}),
    isPaidAvailable: query({feature: 'reactions.paid'}),
    peekAvailableReactions: peek({feature: 'reactions'}),
    peekReaction: peek({feature: 'reactions'}),
    previewPaid: query({feature: 'reactions'}),
    reportParticipantReaction: command({feature: 'reactions'}),
    resetAvailableReactions: command({feature: 'reactions'}),
    searchAvailableEffects: query({feature: 'reactions.effects'}),
    sendReaction: command({feature: 'reactions'}),
    setDefaultReaction: command({feature: 'reactions'}),
    setPaidPrivacy: command({feature: 'reactions.paid'}),
    updateSavedTag: command({feature: 'reactions.savedTags'})
  }
});
