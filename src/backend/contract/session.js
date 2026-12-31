export const sessionContract = Object.freeze({
  domain: 'session',
  capability: 'core',
  methods: Object.freeze([
    'attachUpdates',
    'forceReconnect',
    'getAppConfig',
    'getConfig',
    'getConnectionStatus',
    'getLimit',
    'getMyId',
    'getPeerColors',
    'getPremium',
    'getPrimaryEndpointId',
    'getServerTimeOffset',
    'isOffline',
    'logOut',
    'processUpdate',
    'setLanguage',
    'setThemeParams',
    'startAll',
    'stopAll',
    'subscribeToChannelUpdates',
    'syncUpdates',
    'unsubscribeFromChannelUpdates'
  ])
});
