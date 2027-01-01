import {DEFAULT_SESSION_AVAILABILITY, DEFAULT_SESSION_LIMITS} from '@backend/constants';
import {BACKEND_EVENTS} from '@backend/contract/events';
import {ConnectionState} from '@backend/model';
import {buildService} from './helpers';

export function createMemorySessionService(store, events, context) {
  function setConnection(status) {
    const connection = Object.freeze({status, offline: status === ConnectionState.CLOSED});
    store.connection = connection;
    events.dispatch(BACKEND_EVENTS.CONNECTION_STATUS_CHANGE, connection);
  }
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
    start: () => setConnection(ConnectionState.CONNECTED),
    stop: () => setConnection(ConnectionState.CLOSED),
    logOut: store.auth.logOut,
    getMyId: () => store.myId,
    getPremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    hasAnyAccountPremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    getConnectionStatus: () => store.connection,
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
    peekConnectionStatus: () => store.connection,
    peekPremiumFeaturesHidden: () => true
  });
}
