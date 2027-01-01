import {
  createManagerService,
  requireTelegramProxy,
  requireTelegramRootScope
} from '../transport';

export const sessionBindings = Object.freeze({
  attachUpdates: ['apiUpdatesManager', 'attach'],
  forceReconnect: ['networkerFactory', 'forceReconnectTimeout'],
  getAppConfig: ['apiManager', 'getAppConfig'],
  getAvailability: ['apiManager', 'getAvailability'],
  getConfig: ['apiManager', 'getConfig'],
  getConnectionStatus: ['rootScope', 'getConnectionStatus'],
  getFreeze: ['apiManager', 'getFreeze'],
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
    hasAnyAccountPremium: () =>
      requireTelegramProxy('session.hasAnyAccountPremium').hasSomeonePremium(),
    peekAppConfig: (overwrite) => requireTelegramProxy('session.peekAppConfig').getAppConfig(overwrite),
    peekAvailability: () => requireTelegramProxy('session.peekAvailability').peekAvailability(),
    peekConnectionStatus: () => requireTelegramRootScope('session.peekConnectionStatus').connectionStatus,
    peekExternalLinkAction: (url) => requireTelegramProxy('session.peekExternalLinkAction').peekExternalLinkAction(url),
    peekFreeze: () => requireTelegramProxy('session.peekFreeze').peekFreeze(),
    peekIsTrustedWebPageUrl: (url) => requireTelegramProxy('session.peekIsTrustedWebPageUrl').peekIsTrustedWebPageUrl(url),
    peekLimits: (options) => requireTelegramProxy('session.peekLimits').peekLimits(options),
    peekPremiumFeaturesHidden: () =>
      requireTelegramProxy('session.peekPremiumFeaturesHidden').isPremiumFeaturesHidden(),
    peekPremiumPurchaseBlocked: () =>
      requireTelegramProxy('session.peekPremiumPurchaseBlocked').isPremiumPurchaseBlocked(),
    peekMyId: () => requireTelegramRootScope('session.peekMyId').myId,
    peekPremium: () => requireTelegramRootScope('session.peekPremium').premium
  });
}
