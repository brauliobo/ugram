import {flattenRichMessageSummary} from '@lib/richMessage';
import {createI18nAdapter} from '@/vue/adapters';
import getPeerTranslation from '@hooks/usePeerTranslation';
import backend from '@backend';

function getSource(options) {
  if(options.message) {
    return {
      mid: backend.model.message.id(options.message),
      peerId: options.message.peerId
    };
  }
  return {text: options.textWithEntities};
}

export function createTranslatePopupModel(options) {
  const i18n = createI18nAdapter();
  const listeners = new Set();
  const source = getSource(options);
  const document = backend.model.message.richDocument(options.message);
  const original = document ? flattenRichMessageSummary(document, 0) : options.message ? {
    text: backend.model.message.text(options.message),
    entities: options.message.totalEntities
  } : options.textWithEntities;
  const peerTranslation = options.peerId ? getPeerTranslation(options.peerId) : undefined;
  let language = options.language || peerTranslation?.language() || i18n.getSnapshot().normalizedLanguageCode;
  let translation;
  let loading = false;
  let translateVersion = 0;
  let error;
  let disposed = false;
  const unsubscribePeer = peerTranslation?.subscribe(() => {
    if(!options.language) language = peerTranslation.language();
    emit();
  });

  function emit() {
    if(disposed) return;
    listeners.forEach(listener => listener(getSnapshot()));
  }

  function getSnapshot() {
    return {
      detectedLanguage: options.detectedLanguage,
      language,
      loading,
      error,
      original,
      translation
    };
  }

  async function translate() {
    if(disposed) return;
    const version = ++translateVersion;
    loading = true;
    error = undefined;
    emit();
    try {
      const params = {...source, lang: language};
      const nextTranslation = document ?
        flattenRichMessageSummary(await backend.translations.translateDocument(params), 0) :
        await backend.translations.translateText(params);
      if(disposed || version !== translateVersion) return;
      translation = nextTranslation;
    } catch(reason) {
      if(disposed || version !== translateVersion) return;
      error = reason;
      translation = undefined;
    } finally {
      if(!disposed && version === translateVersion) {
        loading = false;
        emit();
      }
    }
  }

  async function selectLanguage(nextLanguage) {
    language = nextLanguage;
    if(peerTranslation) await peerTranslation.setLanguage(nextLanguage);
    await translate();
  }

  return {
    getSnapshot,
    getLanguageLabel: (value) => i18n.t(`Language.${value}`),
    getSourceText: () => original.text,
    translate,
    selectLanguage,
    copyTranslation: () => {
      if(!translation) return Promise.resolve(false);
      const text = translation.text || '';
      return navigator.clipboard?.writeText(text).then(() => true, () => false) || Promise.resolve(false);
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    dispose() {
      if(disposed) return;
      disposed = true;
      ++translateVersion;
      unsubscribePeer?.();
      listeners.clear();
    }
  };
}
