export const sessionContract = Object.freeze({
  domain: 'session',
  capability: 'core',
  methods: Object.freeze([
    'attachUpdates',
    'forceReconnect',
    'getAppConfig',
    'getConfig',
    'getLimit',
    'getMyId',
    'getPeerColors',
    'getPremium',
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
