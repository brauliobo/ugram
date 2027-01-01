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
    peekAvailability: () => requireTelegramProxy('session.peekAvailability').peekAvailability(),
    peekConnectionStatus: () => networkStatus(requireTelegramRootScope('session.peekConnectionStatus').connectionStatus),
    peekExternalLinkAction: (url) => requireTelegramProxy('session.peekExternalLinkAction').peekExternalLinkAction(url),
    peekFreeze: () => requireTelegramProxy('session.peekFreeze').peekFreeze(),
    peekIsTrustedWebPageUrl: (url) => requireTelegramProxy('session.peekIsTrustedWebPageUrl').peekIsTrustedWebPageUrl(url),
    peekLimits: (options) => requireTelegramProxy('session.peekLimits').peekLimits(options),
    peekPremiumFeaturesHidden: () =>
      requireTelegramProxy('session.peekPremiumFeaturesHidden').isPremiumFeaturesHidden(),
    peekMyId: () => requireTelegramRootScope('session.peekMyId').myId,
    peekPremium: () => requireTelegramRootScope('session.peekPremium').premium
  });
}
