import {
  createManagerService,
  getTelegramProxy,
  getTelegramRootScope,
  requireTelegramProxy,
  subscribeTelegramProxyEvent
} from '../transport';

export const sessionBindings = Object.freeze({
  attachUpdates: ['apiUpdatesManager', 'attach'],
  forceReconnect: ['networkerFactory', 'forceReconnectTimeout'],
  getAppConfig: ['apiManager', 'getAppConfig'],
  getConfig: ['apiManager', 'getConfig'],
  getConnectionStatus: ['rootScope', 'getConnectionStatus'],
  getLimit: ['apiManager', 'getLimit'],
  getMyId: ['rootScope', 'getMyId'],
  getPeerColors: ['apiManager', 'getPeerColors'],
  getPremium: ['rootScope', 'getPremium'],
  getPrimaryEndpointId: ['apiManager', 'getBaseDcId'],
  getServerTimeOffset: ['timeManager', 'getServerTimeOffset'],
  isOffline: ['apiManager', 'isOffline'],
  logOut: ['apiManager', 'logOut'],
  processUpdate: ['apiUpdatesManager', 'processUpdateMessage'],
  setLanguage: ['networkerFactory', 'setLanguage'],
  setThemeParams: ['apiManager', 'setThemeParams'],
  startAll: ['networkerFactory', 'startAll'],
  stopAll: ['networkerFactory', 'stopAll'],
  subscribeToChannelUpdates: ['apiUpdatesManager', 'subscribeToChannelUpdates'],
  syncUpdates: ['apiUpdatesManager', 'forceGetDifference'],
  unsubscribeFromChannelUpdates: ['apiUpdatesManager', 'unsubscribeFromChannelUpdates']
});

export function createSessionService(context) {
  const service = createManagerService(sessionBindings, context);
  return Object.assign(service, {
    clearWorkerInterval: (intervalId) =>
      requireTelegramProxy('session.clearWorkerInterval').clearInterval(intervalId),
    consumePendingShare: () => {
      const proxy = getTelegramProxy();
      if(!proxy) {
        return undefined;
      }
      const share = proxy.share;
      proxy.share = undefined;
      return share;
    },
    decryptPush: (payload, keyIdBase64) =>
      requireTelegramProxy('session.decryptPush').pushSingleManager.decryptPush(payload, keyIdBase64),
    fillPushObject: (notificationData) =>
      requireTelegramProxy('session.fillPushObject').serviceMessagePort.invoke('fillPushObject', notificationData),
    hasSomeonePremium: () =>
      requireTelegramProxy('session.hasSomeonePremium').hasSomeonePremium(),
    isPushRegistered: () =>
      requireTelegramProxy('session.isPushRegistered').pushSingleManager.isRegistered(),
    loadAllStates: () =>
      requireTelegramProxy('session.loadAllStates').loadAllStates(),
    loadCurrentAccountState: () =>
      requireTelegramProxy('session.loadCurrentAccountState').loadCurrentAccountState(),
    onNotificationBuild: (listener) =>
      subscribeTelegramProxyEvent('notificationBuild', listener),
    peekAllTabStates: () => getTelegramProxy()?.getAllTabStates() || [],
    peekAppConfig: (overwrite) => getTelegramProxy()?.getAppConfig(overwrite),
    peekConnectionStatus: () => getTelegramRootScope()?.connectionStatus || {},
    peekHasTabOpenFor: (accountNumber) => Boolean(getTelegramProxy()?.hasTabOpenFor(accountNumber)),
    peekIsPremiumFeaturesHidden: () => {
      const proxy = getTelegramProxy();
      return proxy ? proxy.isPremiumFeaturesHidden() : false;
    },
    peekIsPremiumPurchaseBlocked: () => {
      const proxy = getTelegramProxy();
      return proxy ? proxy.isPremiumPurchaseBlocked() : false;
    },
    peekMyId: () => getTelegramRootScope()?.myId ?? 0,
    peekOldVersion: () => getTelegramProxy()?.oldVersion,
    peekOpenTabsCount: () => getTelegramProxy()?.getOpenTabsCount() || 0,
    peekPremium: () => Boolean(getTelegramRootScope()?.premium),
    peekTabState: () => getTelegramProxy()?.getTabState() || {},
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
      const proxy = getTelegramProxy();
      if(!proxy) {
        return;
      }
      if(typeof proxy.invokeVoid === 'function') {
        proxy.invokeVoid('toggleUninteruptableActivity', payload);
      } else {
        proxy.invoke('toggleUninteruptableActivity', payload);
      }
    },
    unregisterPushDevice: (tokenData) =>
      requireTelegramProxy('session.unregisterPushDevice').pushSingleManager.unregisterDevice(tokenData),
    updateTabState: (key, value) =>
      requireTelegramProxy('session.updateTabState').updateTabState(key, value)
  });
}
