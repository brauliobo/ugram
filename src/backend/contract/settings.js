import {defineDomainContract, command, peek, query, subscribe} from './declare';

export const settingsContract = defineDomainContract({
  domain: 'settings',
  methods: {
    getCountriesList: query({feature: 'core'}),
    getLangDifference: query({feature: 'core'}),
    getLangPack: query({feature: 'core'}),
    getLangStrings: query({feature: 'core'}),
    getLanguages: query({feature: 'core'}),
    getState: query({feature: 'core'}),
    getThemes: query({feature: 'core'}),
    getWallPaperBySlug: query({feature: 'core'}),
    getWallPapers: query({feature: 'core'}),
    notifyLanguageChange: command({feature: 'core'}),
    peekCommonSettings: peek({feature: 'core'}),
    peekState: peek({feature: 'core'}),
    pushToState: command({feature: 'core'}),
    setByKey: command({feature: 'core'}),
    subscribeCommonSettings: subscribe({feature: 'core'}),
    subscribeState: subscribe({feature: 'core'})
  }
});
