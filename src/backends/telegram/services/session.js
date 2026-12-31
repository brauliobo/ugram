import {createManagerService} from '../transport';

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
  return createManagerService(sessionBindings, context);
}
