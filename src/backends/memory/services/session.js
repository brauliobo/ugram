import {DEFAULT_SESSION_LIMITS} from '@backend/constants';
import {buildService} from './helpers';

export function createMemorySessionService(store, _events, context) {
  const connectionStatus = Object.freeze({online: true, status: 'connected'});
  const availability = Object.freeze({
    ageVerification: false,
    autoArchive: false,
    autoTranslate: false,
    manualTranslate: false,
    passkeys: false,
    premiumGiftAttachMenu: false,
    premiumPurchase: false,
    primaryEditedDate: false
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
    getMyId: () => store.myId,
    getPremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    hasAnyAccountPremium: () => Boolean(store.users.get(store.myId)?.flags?.premium),
    isOffline: () => false,
    getConnectionStatus: () => connectionStatus,
    getAvailability: () => availability,
    getFreeze: () => undefined,
    getServerTimeOffset: () => 0,
    getPrimaryEndpointId: () => 1,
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
