import {
  createManagerService,
  requireTelegramProxy,
  subscribeTelegramMirror
} from '../transport';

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
  const service = createManagerService(settingsBindings, context);
  return Object.assign(service, {
    notifyLanguageChange: (language) =>
      requireTelegramProxy('settings.notifyLanguageChange').onLanguageChange(language),
    peekCommonSettings: () => requireTelegramProxy('settings.peekCommonSettings').mirrors.commonSettings,
    peekState: () => requireTelegramProxy('settings.peekState').mirrors.state,
    subscribeCommonSettings: (listener) => subscribeTelegramMirror('commonSettings', listener),
    subscribeState: (listener) => subscribeTelegramMirror('state', listener)
  });
}
