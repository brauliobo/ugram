import {createManagerService} from '../transport';

export const settingsBindings = Object.freeze({
  getCountriesList: ['appLangPackManager', 'getCountriesList'],
  getLangDifference: ['appLangPackManager', 'getDifference'],
  getLangPack: ['appLangPackManager', 'getLangPack'],
  getLangStrings: ['appLangPackManager', 'getStrings'],
  getLanguages: ['appLangPackManager', 'getLanguages'],
  getState: ['appStateManager', 'getState'],
  getThemes: ['appThemesManager', 'getThemes'],
  getWallPaperBySlug: ['appThemesManager', 'getWallPaperBySlug'],
  getWallPapers: ['appThemesManager', 'getWallPapers'],
  pushToState: ['appStateManager', 'pushToState'],
  setByKey: ['appStateManager', 'setByKey']
});

export function createSettingsService(context) {
  return createManagerService(settingsBindings, context);
}
