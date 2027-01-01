import {defineDomainContract, command, query} from './declare';

export const botsContract = defineDomainContract({
  domain: 'bots',
  methods: {
    allowSendMessage: command({feature: 'bots.miniApps'}),
    callbackButtonClick: command({feature: 'bots.inline'}),
    canSendMessage: query({feature: 'bots.miniApps'}),
    checkBotDownloadFileParams: query({feature: 'bots.miniApps'}),
    checkSwitchReturn: query({feature: 'bots.inline'}),
    checkUsername: query({feature: 'bots.miniApps'}),
    createManagedBot: command({feature: 'bots.miniApps'}),
    getAttachMenuBot: query({feature: 'bots.miniApps'}),
    getAttachMenuBots: query({feature: 'bots.miniApps'}),
    getBotApp: query({feature: 'bots.miniApps'}),
    getBotRecommendations: query({feature: 'bots.miniApps'}),
    getInlineResults: query({feature: 'bots.inline'}),
    getPopularAppBots: query({feature: 'bots.miniApps'}),
    getChatRequest: query({feature: 'bots.miniApps'}),
    getPreparedMessage: query({feature: 'bots.inline'}),
    invokeWebViewCustomMethod: command({feature: 'bots.miniApps'}),
    prolongWebView: command({feature: 'bots.miniApps'}),
    requestWebView: command({feature: 'bots.miniApps'}),
    sendInlineResult: command({feature: 'bots.inline'}),
    sendWebViewData: command({feature: 'bots.miniApps'}),
    switchInlineQuery: command({feature: 'bots.inline'}),
    switchToPM: command({feature: 'bots.inline'}),
    toggleBotInAttachMenu: command({feature: 'bots.miniApps'}),
    toggleEmojiStatusPermission: command({feature: 'bots.miniApps'}),
    addToChat: command({feature: 'bots'}),
    sendRequestedPeer: command({feature: 'bots'}),
    start: command({feature: 'bots'}),
    unblock: command({feature: 'bots'}),
    getInfo: query({feature: 'bots'}),
    setInfo: command({feature: 'bots'})
  }
});
