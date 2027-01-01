import {defineDomainContract, command} from './declare';

export const translationsContract = defineDomainContract({
  domain: 'translations',
  methods: {
    summarizeText: command({feature: 'translations'}),
    togglePeerTranslations: command({feature: 'translations'}),
    translateDocument: command({feature: 'translations'}),
    translateText: command({feature: 'translations'})
  }
});
