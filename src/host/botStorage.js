import rootScope from '@lib/rootScope';

export const botStorage = Object.freeze({
  clear(botId) {
    return rootScope.managers.appBotsManager.clearBotDeviceStorage(botId);
  },
  get(botId, key) {
    return rootScope.managers.appBotsManager.readBotDeviceStorage(botId, key);
  },
  getInternal(botId, key) {
    return rootScope.managers.appBotsManager.readBotInternalStorage(botId, key);
  },
  set(botId, key, value) {
    return rootScope.managers.appBotsManager.writeBotDeviceStorage(botId, key, value);
  },
  setInternal(botId, key, value) {
    return rootScope.managers.appBotsManager.writeBotInternalStorage(botId, key, value);
  }
});

export default botStorage;
