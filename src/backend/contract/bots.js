import {defineDomainContract, command, query} from './declare';

export const botsContract = defineDomainContract({
  domain: 'bots',
  methods: {
    allowSendMessage: command({feature: 'bots'}),
    callbackButtonClick: command({feature: 'bots'}),
    canSendMessage: query({feature: 'bots'}),
    checkBotDownloadFileParams: query({feature: 'bots'}),
    checkSwitchReturn: query({feature: 'bots'}),
    checkUsername: query({feature: 'bots'}),
    clearBotDeviceStorage: command({feature: 'bots'}),
    createManagedBot: command({feature: 'bots'}),
    getAttachMenuBot: query({feature: 'bots'}),
    getAttachMenuBots: query({feature: 'bots'}),
    getBotApp: query({feature: 'bots'}),
    getBotRecommendations: query({feature: 'bots'}),
    getInlineResults: query({feature: 'bots'}),
    getPopularAppBots: query({feature: 'bots'}),
    getPreparedMessage: query({feature: 'bots'}),
    invokeWebViewCustomMethod: command({feature: 'bots'}),
    prolongWebView: command({feature: 'bots'}),
    readBotDeviceStorage: query({feature: 'bots'}),
    readBotInternalStorage: query({feature: 'bots'}),
    requestWebView: command({feature: 'bots'}),
    sendInlineResult: command({feature: 'bots'}),
    sendWebViewData: command({feature: 'bots'}),
    switchInlineQuery: command({feature: 'bots'}),
    switchToPM: command({feature: 'bots'}),
    toggleBotInAttachMenu: command({feature: 'bots'}),
    toggleEmojiStatusPermission: command({feature: 'bots'}),
    writeBotDeviceStorage: command({feature: 'bots'}),
    writeBotInternalStorage: command({feature: 'bots'})
  }
});
