import {createManagerService} from '../transport';

export const translationsBindings = Object.freeze({
  summarizeText: ['appTranslationsManager', 'summarizeText'],
  togglePeerTranslations: ['appTranslationsManager', 'togglePeerTranslations'],
  translateText: ['appTranslationsManager', 'translateText']
});

export function createTranslationsService(context) {
  return createManagerService(translationsBindings, context);
}
