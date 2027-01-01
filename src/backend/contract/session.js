import {defineDomainContract, command, peek, query, subscribe} from './declare';

export const sessionContract = defineDomainContract({
  domain: 'session',
  methods: {
    attachUpdates: command({feature: 'core'}),
    forceReconnect: command({feature: 'core'}),
    getAppConfig: query({feature: 'session.config'}),
    getConfig: query({feature: 'session.config'}),
    getConnectionStatus: query({feature: 'core'}),
    getLimits: query({feature: 'core'}),
    getMyId: query({feature: 'core'}),
    getPremium: query({feature: 'session.premium'}),
    getPrimaryEndpointId: query({feature: 'core'}),
    getServerTimeOffset: query({feature: 'core'}),
    hasAnyAccountPremium: query({feature: 'session.premium'}),
    isOffline: query({feature: 'core'}),
    loadAllStates: query({feature: 'core'}),
    loadCurrentAccountState: query({feature: 'core'}),
    logOut: command({feature: 'core'}),
    peekAppConfig: peek({feature: 'session.config'}),
    peekConnectionStatus: peek({feature: 'core'}),
    peekLimits: peek({feature: 'core'}),
    peekPremiumFeaturesHidden: peek({feature: 'session.premium'}),
    peekPremiumPurchaseBlocked: peek({feature: 'session.premium'}),
    peekMyId: peek({feature: 'core'}),
    peekPremium: peek({feature: 'session.premium'}),
    processUpdate: command({feature: 'core'}),
    sendAccountState: command({feature: 'core'}),
    sendAllStates: command({feature: 'core'}),
    setLanguage: command({feature: 'core'}),
    startAll: command({feature: 'core'}),
    stop: command({feature: 'core'}),
    subscribeToChannelUpdates: subscribe({feature: 'core'}),
    sync: command({feature: 'core'}),
    unsubscribeFromChannelUpdates: command({feature: 'core'})
  }
});
