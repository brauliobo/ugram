export const settingsContract = Object.freeze({
  domain: 'settings',
  capability: 'core',
  methods: Object.freeze([
    'getCountriesList',
    'getLangDifference',
    'getLangPack',
    'getLangStrings',
    'getLanguages',
    'getState',
    'getThemes',
    'getWallPaperBySlug',
    'getWallPapers',
    'notifyLanguageChange',
    'pushToState',
    'setByKey',
    'subscribeCommonSettings',
    'subscribeState'
  ]),
  peeks: Object.freeze([
    'peekCommonSettings',
    'peekState'
  ])
});
