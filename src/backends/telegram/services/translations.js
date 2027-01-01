import {createManagerService} from '../transport';

export const translationsBindings = Object.freeze({
  summarizeText: ['appTranslationsManager', 'summarizeText'],
  togglePeerTranslations: ['appTranslationsManager', 'togglePeerTranslations'],
  translateDocument: ['appMessagesManager', 'translateRichMessage', ({peerId, mid, lang}) =>
    [{peerId, mids: [mid], toLang: lang}], ({result}) => result[0]],
  translateText: ['appTranslationsManager', 'translateText']
});

export function createTranslationsService(context) {
  return createManagerService(translationsBindings, context);
}
