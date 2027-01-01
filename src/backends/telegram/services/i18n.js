import {createManagerService} from '../transport';

const languageInfo = (language) => ({
  code: language.lang_code,
  name: language.name,
  nativeName: language.native_name,
  rtl: !!language.pFlags.rtl,
  official: !!language.pFlags.official,
  beta: !!language.pFlags.beta,
  translationsUrl: language.translations_url
});

export const i18nBindings = Object.freeze({
  getCountries: ['appLangPackManager', 'getCountriesList'],
  getLangDifference: ['appLangPackManager', 'getDifference'],
  getLangPack: ['appLangPackManager', 'getLangPack', ({language, pack, force}) => [language, pack, force]],
  getLangStrings: ['appLangPackManager', 'getStrings'],
  getLanguage: ['appLangPackManager', 'getLanguage', undefined, languageInfo],
  getLanguages: ['appLangPackManager', 'getLanguages', undefined, (languages) => languages.map(languageInfo)]
});

export function createI18nService(context) {
  return createManagerService(i18nBindings, context);
}
