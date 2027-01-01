import {defineDomainContract, query} from './declare';

export const i18nContract = defineDomainContract({
  domain: 'i18n',
  methods: {
    getCountries: query({feature: 'i18n.remoteLangPack'}),
    getLangDifference: query({feature: 'i18n.remoteLangPack'}),
    getLangPack: query({feature: 'i18n.remoteLangPack'}),
    getLangStrings: query({feature: 'i18n.remoteLangPack'}),
    getLanguage: query({feature: 'i18n.remoteLangPack', returns: 'LanguageInfo'}),
    getLanguages: query({feature: 'i18n.remoteLangPack', returns: 'LanguageInfo[]'})
  }
});
