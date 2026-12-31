import {buildService} from './helpers';

export function createMemorySessionService(store, _events, context) {
  const connectionStatus = Object.freeze({online: true, status: 'connected'});
  const appConfig = Object.freeze({});
  const limits = Object.freeze({
    albumSize:      10,
    captionLength:  4096,
    fileSize:       100 * 1024 * 1024,
    messageLength:  4096,
    photoMimeTypes: Object.freeze(['image/jpeg', 'image/png']),
    pinnedDialogs:  100
  });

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
    getLimit: () => 100,
    getLimits: () => limits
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
