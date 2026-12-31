import {buildService} from './helpers';

export function createMemorySessionService(store, _events, context) {
  const connectionStatus = Object.freeze({online: true, status: 'connected'});
  const appConfig = Object.freeze({});

  return buildService('session', context, {
    getMyId: () => store.myId,
    getPremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    hasSomeonePremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    isOffline: () => false,
    getConnectionStatus: () => connectionStatus,
    getServerTimeOffset: () => 0,
    getAppConfig: () => appConfig,
    getConfig: () => Object.freeze({}),
    getPrimaryEndpointId: () => 1,
    getLimit: () => 100
  }, {
    peekMyId: () => store.myId,
    peekPremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    peekAppConfig: () => appConfig,
    peekConnectionStatus: () => connectionStatus,
    peekIsPremiumFeaturesHidden: () => true,
    peekIsPremiumPurchaseBlocked: () => true,
    peekOpenTabsCount: () => 1,
    peekAllTabStates: () => Object.freeze([]),
    peekTabState: () => undefined,
    peekHasTabOpenFor: () => false,
    peekOldVersion: () => undefined
  });
}
