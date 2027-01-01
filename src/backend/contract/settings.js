import {defineDomainContract, command, peek, query, subscribe} from './declare';

export const settingsContract = defineDomainContract({
  domain: 'settings',
  methods: {
    getState: query({feature: 'core'}),
    notifyLanguageChange: command({feature: 'core'}),
    peekCommonSettings: peek({feature: 'core'}),
    peekState: peek({feature: 'core'}),
    pushToState: command({feature: 'core'}),
    setByKey: command({feature: 'core'}),
    subscribeCommonSettings: subscribe({feature: 'core'}),
    subscribeState: subscribe({feature: 'core'})
  }
});
