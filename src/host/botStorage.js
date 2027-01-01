import rootScope from '@lib/rootScope';
import {requireHostProxy} from '@/host/runtime';

export const botStorage = Object.freeze({
  clear(botId) {
    requireHostProxy('botStorage.clear');
    return rootScope.managers.appBotsManager.clearBotDeviceStorage(botId);
  },
  get(botId, key) {
    requireHostProxy('botStorage.get');
    return rootScope.managers.appBotsManager.readBotDeviceStorage(botId, key);
  },
  getInternal(botId, key) {
    requireHostProxy('botStorage.getInternal');
    return rootScope.managers.appBotsManager.readBotInternalStorage(botId, key);
  },
  set(botId, key, value) {
    requireHostProxy('botStorage.set');
    return rootScope.managers.appBotsManager.writeBotDeviceStorage(botId, key, value);
  },
  setInternal(botId, key, value) {
    requireHostProxy('botStorage.setInternal');
    return rootScope.managers.appBotsManager.writeBotInternalStorage(botId, key, value);
  }
});

export default botStorage;
