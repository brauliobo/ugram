import {DEFAULT_SESSION_AVAILABILITY, DEFAULT_SESSION_LIMITS} from '@backend/constants';
import {ConnectionState} from '@backend/model';
import {buildService} from './helpers';

export function createMemorySessionService(store, _events, context) {
  const connectionStatus = Object.freeze({status: ConnectionState.CONNECTED, offline: false});
  const availability = Object.freeze({
    ...DEFAULT_SESSION_AVAILABILITY,
    premiumPurchase: false
  });
  const limits = Object.freeze({
    ...DEFAULT_SESSION_LIMITS,
    fileSize: 100 * 1024 * 1024,
    folders: 10,
    joinedSharedFolders: 3,
    pinnedDialogs: 100,
    reactionsPerMessage: 11
  });

  return buildService('session', context, {
    start: () => {},
    logOut: () => {},
    getMyId: () => store.myId,
    getPremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    hasAnyAccountPremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    getConnectionStatus: () => connectionStatus,
    getAvailability: () => availability,
    getFreeze: () => undefined,
    getServerTimeOffset: () => 0,
    getLimits: () => limits
  }, {
    peekMyId: () => store.myId,
    peekPremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    peekAvailability: () => availability,
    peekExternalLinkAction: () => undefined,
    peekFreeze: () => undefined,
    peekIsTrustedWebPageUrl: () => true,
    peekLimits: () => limits,
    peekConnectionStatus: () => connectionStatus,
    peekPremiumFeaturesHidden: () => true
  });
}
