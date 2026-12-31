import {createManagerService} from '../transport';

export const botsBindings = Object.freeze({
  allowSendMessage: ['appBotsManager', 'allowSendMessage'],
  callbackButtonClick: ['appInlineBotsManager', 'callbackButtonClick'],
  canSendMessage: ['appBotsManager', 'canSendMessage'],
  checkBotDownloadFileParams: ['appBotsManager', 'checkBotDownloadFileParams'],
  checkSwitchReturn: ['appInlineBotsManager', 'checkSwitchReturn'],
  checkUsername: ['appBotsManager', 'checkUsername'],
  clearBotDeviceStorage: ['appBotsManager', 'clearBotDeviceStorage'],
  createManagedBot: ['appBotsManager', 'createManagedBot'],
  getAttachMenuBot: ['appAttachMenuBotsManager', 'getAttachMenuBot'],
  getAttachMenuBots: ['appAttachMenuBotsManager', 'getAttachMenuBots'],
  getBotApp: ['appAttachMenuBotsManager', 'getBotApp'],
  getBotRecommendations: ['appBotsManager', 'getBotRecommendations'],
  getInlineResults: ['appInlineBotsManager', 'getInlineResults'],
  getPopularAppBots: ['appAttachMenuBotsManager', 'getPopularAppBots'],
  getPreparedMessage: ['appBotsManager', 'getPreparedMessage'],
  invokeWebViewCustomMethod: ['appAttachMenuBotsManager', 'invokeWebViewCustomMethod'],
  prolongWebView: ['appAttachMenuBotsManager', 'prolongWebView'],
  readBotDeviceStorage: ['appBotsManager', 'readBotDeviceStorage'],
  readBotInternalStorage: ['appBotsManager', 'readBotInternalStorage'],
  requestWebView: ['appAttachMenuBotsManager', 'requestWebView'],
  sendInlineResult: ['appInlineBotsManager', 'sendInlineResult'],
  sendWebViewData: ['appAttachMenuBotsManager', 'sendWebViewData'],
  switchInlineQuery: ['appInlineBotsManager', 'switchInlineQuery'],
  switchToPM: ['appInlineBotsManager', 'switchToPM'],
  toggleBotInAttachMenu: ['appAttachMenuBotsManager', 'toggleBotInAttachMenu'],
  toggleEmojiStatusPermission: ['appBotsManager', 'toggleEmojiStatusPermission'],
  writeBotDeviceStorage: ['appBotsManager', 'writeBotDeviceStorage'],
  writeBotInternalStorage: ['appBotsManager', 'writeBotInternalStorage']
});

export function createBotsService(context) {
  return createManagerService(botsBindings, context);
}
