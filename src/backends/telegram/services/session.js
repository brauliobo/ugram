import {
  createManagerService,
  requireTelegramProxy,
  requireTelegramRootScope,
  subscribeTelegramProxyEvent
} from '../transport';

export const sessionBindings = Object.freeze({
  attachUpdates: ['apiUpdatesManager', 'attach'],
  forceReconnect: ['networkerFactory', 'forceReconnectTimeout'],
  getAppConfig: ['apiManager', 'getAppConfig'],
  getConfig: ['apiManager', 'getConfig'],
  getConnectionStatus: ['rootScope', 'getConnectionStatus'],
  getLimits: ['apiManager', 'getLimits'],
  getMyId: ['rootScope', 'getMyId'],
  getPremium: ['rootScope', 'getPremium'],
  getPrimaryEndpointId: ['apiManager', 'getBaseDcId'],
  getServerTimeOffset: ['timeManager', 'getServerTimeOffset'],
  isOffline: ['apiManager', 'isOffline'],
  logOut: ['apiManager', 'logOut'],
  processUpdate: ['apiUpdatesManager', 'processUpdateMessage'],
  setLanguage: ['networkerFactory', 'setLanguage'],
  startAll: ['networkerFactory', 'startAll'],
  stop: ['networkerFactory', 'stopAll'],
  subscribeToChannelUpdates: ['apiUpdatesManager', 'subscribeToChannelUpdates'],
  sync: ['apiUpdatesManager', 'forceGetDifference'],
  unsubscribeFromChannelUpdates: ['apiUpdatesManager', 'unsubscribeFromChannelUpdates']
});

export function createSessionService(context) {
  const service = createManagerService(sessionBindings, context);
  return Object.assign(service, {
    clearWorkerInterval: (intervalId) =>
      requireTelegramProxy('session.clearWorkerInterval').clearInterval(intervalId),
    decryptPush: (payload, keyIdBase64) =>
      requireTelegramProxy('session.decryptPush').pushSingleManager.decryptPush(payload, keyIdBase64),
    fillPushObject: (notificationData) =>
      requireTelegramProxy('session.fillPushObject').serviceMessagePort.invoke('fillPushObject', notificationData),
    hasAnyAccountPremium: () =>
      requireTelegramProxy('session.hasAnyAccountPremium').hasSomeonePremium(),
    isPushRegistered: () =>
      requireTelegramProxy('session.isPushRegistered').pushSingleManager.isRegistered(),
    loadAllStates: () =>
      requireTelegramProxy('session.loadAllStates').loadAllStates(),
    loadCurrentAccountState: () =>
      requireTelegramProxy('session.loadCurrentAccountState').loadCurrentAccountState(),
    onNotificationBuild: (listener) =>
      subscribeTelegramProxyEvent('notificationBuild', listener),
    peekAppConfig: (overwrite) => requireTelegramProxy('session.peekAppConfig').getAppConfig(overwrite),
    peekConnectionStatus: () => requireTelegramRootScope('session.peekConnectionStatus').connectionStatus,
    peekLimits: (options) => requireTelegramProxy('session.peekLimits').peekLimits(options),
    peekPremiumFeaturesHidden: () =>
      requireTelegramProxy('session.peekPremiumFeaturesHidden').isPremiumFeaturesHidden(),
    peekPremiumPurchaseBlocked: () =>
      requireTelegramProxy('session.peekPremiumPurchaseBlocked').isPremiumPurchaseBlocked(),
    peekMyId: () => requireTelegramRootScope('session.peekMyId').myId,
    peekPremium: () => requireTelegramRootScope('session.peekPremium').premium,
    registerPushDevice: (tokenData) =>
      requireTelegramProxy('session.registerPushDevice').pushSingleManager.registerDevice(tokenData),
    registerThreadedWorker: (options) =>
      requireTelegramProxy('session.registerThreadedWorker').registerThreadedWorker(options),
    sendAccountState: (accountNumber, state) =>
      requireTelegramProxy('session.sendAccountState').sendAccountState(accountNumber, state),
    sendAllStates: (loadedStates, skipAccountNumber) =>
      requireTelegramProxy('session.sendAllStates').sendAllStates(loadedStates, skipAccountNumber),
    sendEnvironment: () =>
      requireTelegramProxy('session.sendEnvironment').sendEnvironment(),
    setWorkerInterval: (callback, ms) =>
      requireTelegramProxy('session.setWorkerInterval').setInterval(callback, ms),
    toggleUninteruptableActivity: (payload) => {
      requireTelegramProxy('session.toggleUninteruptableActivity').invokeVoid('toggleUninteruptableActivity', payload);
    },
    unregisterPushDevice: (tokenData) =>
      requireTelegramProxy('session.unregisterPushDevice').pushSingleManager.unregisterDevice(tokenData)
  });
}
