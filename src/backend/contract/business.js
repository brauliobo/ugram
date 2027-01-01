import {defineDomainContract, command, query} from './declare';

export const businessContract = defineDomainContract({
  domain: 'business',
  methods: {
    checkQuickReplyShortcut: query({feature: 'business'}),
    confirmBotConnection: command({feature: 'business'}),
    createBusinessChatLink: command({feature: 'business'}),
    createQuickReplyMessage: command({feature: 'business'}),
    deleteBusinessChatLink: command({feature: 'business'}),
    getQuickReplyMessages: query({feature: 'business'}),
    deleteQuickReplyMessages: command({feature: 'business'}),
    deleteQuickReplyShortcut: command({feature: 'business'}),
    disablePeerConnectedBot: command({feature: 'business'}),
    editBusinessChatLink: command({feature: 'business'}),
    editQuickReplyShortcut: command({feature: 'business'}),
    getBotConnectionReviews: query({feature: 'business'}),
    getBusinessChatLinks: query({feature: 'business'}),
    getConnectedBot: query({feature: 'business'}),
    getQuickReplies: query({feature: 'business', returns: 'QuickRepliesPage'}),
    rejectBotConnection: command({feature: 'business'}),
    reorderQuickReplies: command({feature: 'business'}),
    resolveBusinessChatLink: query({feature: 'business'}),
    searchBusinessBots: query({feature: 'business'}),
    sendQuickReplyMessages: command({feature: 'business'}),
    sendQuickReplyShortcut: command({feature: 'business'}),
    toggleConnectedBotPaused: command({feature: 'business'}),
    updateBusinessAwayMessage: command({feature: 'business'}),
    updateBusinessGreetingMessage: command({feature: 'business'}),
    updateBusinessIntro: command({feature: 'business'}),
    updateBusinessLocation: command({feature: 'business'}),
    updateBusinessWorkHours: command({feature: 'business'}),
    updateConnectedBot: command({feature: 'business'})
  }
});
