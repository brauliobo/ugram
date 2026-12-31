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
    'pushToState',
    'setByKey'
  ])
});
