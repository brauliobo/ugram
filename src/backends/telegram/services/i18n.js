import {createManagerService} from '../transport';

export const i18nBindings = Object.freeze({
  getCountries: ['appLangPackManager', 'getCountriesList'],
  getLangDifference: ['appLangPackManager', 'getDifference'],
  getLangPack: ['appLangPackManager', 'getLangPack', ({language, pack, force}) => [language, pack, force]],
  getLangStrings: ['appLangPackManager', 'getStrings'],
  getLanguages: ['appLangPackManager', 'getLanguages']
});

export function createI18nService(context) {
  return createManagerService(i18nBindings, context);
}
