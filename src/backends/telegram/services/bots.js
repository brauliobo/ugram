import {createManagerService} from '../transport';

export const botsBindings = Object.freeze({
  allowSendMessage: ['appBotsManager', 'allowSendMessage'],
  callbackButtonClick: ['appInlineBotsManager', 'callbackButtonClick', ({peerId, mid, button, game}) => [peerId, mid, button, game]],
  canSendMessage: ['appBotsManager', 'canSendMessage'],
  checkBotDownloadFileParams: ['appBotsManager', 'checkBotDownloadFileParams', ({botId, fileName, url}) => [botId, fileName, url]],
  checkSwitchReturn: ['appInlineBotsManager', 'checkSwitchReturn'],
  checkUsername: ['appBotsManager', 'checkUsername'],
  createManagedBot: ['appBotsManager', 'createManagedBot'],
  getAttachMenuBot: ['appAttachMenuBotsManager', 'getAttachMenuBot'],
  getAttachMenuBots: ['appAttachMenuBotsManager', 'getAttachMenuBots'],
  getBotApp: ['appAttachMenuBotsManager', 'getBotApp'],
  getBotRecommendations: ['appBotsManager', 'getBotRecommendations'],
  getInlineResults: ['appInlineBotsManager', 'getInlineResults', ({peerId, botId, query, offset, geo}) => [peerId, botId, query, offset, geo]],
  getPopularAppBots: ['appAttachMenuBotsManager', 'getPopularAppBots'],
  getPreviews: ['appBotsManager', 'getBotPreviewMedias'],
  getPreviewEditor: ['appBotsManager', 'getBotPreviewInfo'],
  savePreview: ['appBotsManager', 'saveBotPreview'],
  deletePreviews: ['appBotsManager', 'deleteBotPreviewMedia'],
  reorderPreviews: ['appBotsManager', 'reorderBotPreviewMedias'],
  getVerification: ['appBotsManager', 'getVerification'],
  setVerification: ['appBotsManager', 'setCustomVerification'],
  getChatRequest: ['appAttachMenuBotsManager', 'getRequestedWebViewButton'],
  getPreparedMessage: ['appBotsManager', 'getPreparedMessage'],
  invokeWebViewCustomMethod: ['appAttachMenuBotsManager', 'invokeWebViewCustomMethod', ({botId, customMethod, params}) => [botId, customMethod, params]],
  prolongWebView: ['appAttachMenuBotsManager', 'prolongWebView'],
  requestWebView: ['appAttachMenuBotsManager', 'requestWebView'],
  sendInlineResult: ['appInlineBotsManager', 'sendInlineResult', ({peerId, botId, queryAndResultIds, options}) => [peerId, botId, queryAndResultIds, options]],
  sendWebViewData: ['appAttachMenuBotsManager', 'sendWebViewData', ({botId, buttonText, data}) => [botId, buttonText, data]],
  switchInlineQuery: ['appInlineBotsManager', 'switchInlineQuery', ({peerId, threadId, botId, query}) => [peerId, threadId, botId, query]],
  switchToPM: ['appInlineBotsManager', 'switchToPM', ({fromPeerId, botId, startParam}) => [fromPeerId, botId, startParam]],
  toggleBotInAttachMenu: ['appAttachMenuBotsManager', 'toggleBotInAttachMenu', ({botId, enabled, writeAllowed}) => [botId, enabled, writeAllowed]],
  toggleEmojiStatusPermission: ['appBotsManager', 'toggleEmojiStatusPermission'],
  addToChat: ['appMessagesManager', 'addBotToChat', ({botPeerId, chatPeerId, startParam}) => [botPeerId, chatPeerId.toChatId(), startParam]],
  sendRequestedPeer: ['appMessagesManager', 'sendBotRequestedPeer', ({peerId, buttonId, requestedPeerIds, source}) => [peerId, buttonId, requestedPeerIds, source]],
  start: ['appMessagesManager', 'startBot', ({botPeerId, chatPeerId, startParam}) => [botPeerId, chatPeerId?.toChatId(), startParam]],
  unblock: ['appMessagesManager', 'unblockBot'],
  getInfo: ['appProfileManager', 'getBotInfo'],
  setInfo: ['appProfileManager', 'setBotInfo', ({botPeerId, name, about}) => [botPeerId, name, about]]
});

export function createBotsService(context) {
  return createManagerService(botsBindings, context);
}
