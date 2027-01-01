import {defineDomainContract, command, peek, query} from './declare';

export const sessionContract = defineDomainContract({
  domain: 'session',
  methods: {
    forceReconnect: command({feature: 'session.reconnect'}),
    getAvailability: query({feature: 'core'}),
    getConnectionStatus: query({feature: 'core'}),
    getFreeze: query({feature: 'core'}),
    getLimits: query({feature: 'core'}),
    getMyId: query({feature: 'core'}),
    getPremium: query({feature: 'session.premium'}),
    getServerTimeOffset: query({feature: 'core'}),
    hasAnyAccountPremium: query({feature: 'session.premium'}),
    logOut: command({feature: 'core'}),
    peekAvailability: peek({feature: 'core'}),
    peekConnectionStatus: peek({feature: 'core'}),
    peekExternalLinkAction: peek({feature: 'core'}),
    peekFreeze: peek({feature: 'core'}),
    peekIsTrustedWebPageUrl: peek({feature: 'core'}),
    peekLimits: peek({feature: 'core'}),
    peekPremiumFeaturesHidden: peek({feature: 'session.premium'}),
    peekMyId: peek({feature: 'core'}),
    peekPremium: peek({feature: 'session.premium'}),
    start: command({feature: 'core'}),
    startLinkAuthorization: command({feature: 'session.linkAuthorization'}),
    stop: command({feature: 'core'}),
    sync: command({feature: 'session.reconnect'})
  }
});
