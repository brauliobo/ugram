import {createI18nAdapter} from '@/vue/adapters';
import getPeerTranslation from '@hooks/usePeerTranslation';

function getSource(options) {
  if(options.message) {
    return {
      mid: options.message.mid,
      peerId: options.message.peerId
    };
  }
  return {text: options.textWithEntities};
}

export function createTranslatePopupModel(options, managers) {
  const i18n = createI18nAdapter();
  const listeners = new Set();
  const source = getSource(options);
  const peerTranslation = options.peerId ? getPeerTranslation(options.peerId) : undefined;
  let language = options.language || peerTranslation?.language() || i18n.getSnapshot().normalizedLanguageCode;
  let translation;
  let loading = false;
  let error;
  let disposed = false;
  const unsubscribePeer = peerTranslation?.subscribe(() => {
    if(!options.language) language = peerTranslation.language();
    emit();
  });
  const unsubscribeI18n = i18n.subscribe(emit);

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
      original: options.message ? {
        text: options.message.message,
        entities: options.message.totalEntities
      } : options.textWithEntities,
      translation
    };
  }

  async function translate() {
    if(disposed || loading) return;
    loading = true;
    error = undefined;
    emit();
    try {
      translation = await managers.appTranslationsManager.translateText({...source, lang: language});
    } catch(reason) {
      error = reason;
      translation = undefined;
    } finally {
      loading = false;
      emit();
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
    getSourceText: () => options.message?.message || options.textWithEntities?.text || '',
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
      unsubscribePeer?.();
      unsubscribeI18n?.();
      listeners.clear();
    }
  };
}
