import {createManagerService} from '../transport';

export const i18nBindings = Object.freeze({
  getCountries: ['appLangPackManager', 'getCountriesList'],
  getLangDifference: ['appLangPackManager', 'getDifference'],
  getLangPack: ['appLangPackManager', 'getLangPack', ({language, pack, force}) => [language, pack, force]],
  getLangStrings: ['appLangPackManager', 'getStrings'],
  getLanguages: ['appLangPackManager', 'getLanguages']
});

export function createI18nService(context) {
  const service = createManagerService(i18nBindings, context);
  const rawGetLanguages = service.getLanguages;
  return Object.assign(service, {
    getLanguages: async(...args) => {
      const languages = await rawGetLanguages(...args);
      return Array.isArray(languages) ? languages.map((language) => ({
        code: language.lang_code,
        name: language.name,
        nativeName: language.native_name,
        rtl: !!language.pFlags?.rtl,
        official: !!language.pFlags?.official,
        beta: !!language.pFlags?.beta,
        translationsUrl: language.translations_url
      })) : [];
    }
  });
}
