import {networkStatus} from '../connection';
import {readAccountRef} from '@backend/accountRef';
import {
  createManagerService,
  invokeTelegramManager,
  requireTelegramProxy,
  requireTelegramRootScope
} from '../transport';

export const sessionBindings = Object.freeze({
  forceReconnect: ['networkerFactory', 'forceReconnectTimeout'],
  getAvailability: ['apiManager', 'getAvailability'],
  getConnectionStatus: ['apiManager', 'getNormalizedConnectionStatus'],
  getFreeze: ['apiManager', 'getFreeze'],
  getLimits: ['apiManager', 'getLimits'],
  getMyId: ['rootScope', 'getMyId'],
  getPremium: ['rootScope', 'getPremium'],
  getServerTimeOffset: ['timeManager', 'getServerTimeOffset'],
  logOut: ['apiManager', 'logOut', (options) => [
    options?.migrateTo !== undefined ? readAccountRef(options.migrateTo).accountId : undefined
  ]],
  stop: ['networkerFactory', 'stopAll'],
  sync: ['apiUpdatesManager', 'forceGetDifference']
});

export function createSessionService(context) {
  const service = createManagerService(sessionBindings, context);
  return Object.assign(service, {
    start: async() => {
      await Promise.all([
        invokeTelegramManager('networkerFactory', 'startAll', [], context),
        invokeTelegramManager('apiUpdatesManager', 'attach', [], context)
      ]);
    },
    startLinkAuthorization: () => requireTelegramProxy('session.startLinkAuthorization').startLinkAuthorization(),
    hasAnyAccountPremium: () =>
      requireTelegramProxy('session.hasAnyAccountPremium').hasSomeonePremium(),
    peekAvailability: () => requireTelegramProxy('session.peekAvailability', context).peekAvailability(),
    peekConnectionStatus: () => networkStatus(requireTelegramRootScope('session.peekConnectionStatus', context).connectionStatus),
    peekExternalLinkAction: (url) => requireTelegramProxy('session.peekExternalLinkAction', context).peekExternalLinkAction(url),
    peekFreeze: () => requireTelegramProxy('session.peekFreeze', context).peekFreeze(),
    peekIsTrustedWebPageUrl: (url) => requireTelegramProxy('session.peekIsTrustedWebPageUrl', context).peekIsTrustedWebPageUrl(url),
    peekLimits: (options) => requireTelegramProxy('session.peekLimits', context).peekLimits(options),
    peekPremiumFeaturesHidden: () =>
      requireTelegramProxy('session.peekPremiumFeaturesHidden', context).isPremiumFeaturesHidden(),
    peekMyId: () => requireTelegramRootScope('session.peekMyId', context).myId,
    peekPremium: () => requireTelegramRootScope('session.peekPremium', context).premium
  });
}
