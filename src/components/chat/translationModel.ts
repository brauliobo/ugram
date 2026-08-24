import type {FormatterArguments, LangPackKey} from '@lib/langPack';

export type TranslationPeerSnapshot = {
  peerLanguage?: TranslatableLanguageISO,
  language: TranslatableLanguageISO,
  enabled: boolean,
  canTranslate: boolean,
  shouldShow: boolean | undefined,
  premium: boolean
};

export type TranslationPeerHandle = {
  getSnapshot: () => TranslationPeerSnapshot,
  setLanguage: (language: TranslatableLanguageISO) => Promise<void> | void,
  setEnabled: (enabled: boolean) => Promise<void> | void,
  dispose: () => void
};

export type TranslationModelAdapter = {
  getDefaultLanguage: () => TranslatableLanguageISO,
  createPeerTranslation: (peerId: PeerId, onChange: () => void) => TranslationPeerHandle,
  subscribeLanguage: (onChange: () => void) => () => void,
  translate: (key: LangPackKey, args?: FormatterArguments) => string,
  pickLanguage: () => Promise<TranslatableLanguageISO>,
  addDoNotTranslate: (language: TranslatableLanguageISO) => Promise<void> | void,
  hidePeer: (peerId: PeerId) => Promise<void> | void,
  showPremium: () => void
};

export type TranslationModelState = TranslationPeerSnapshot & {
  peerId: PeerId,
  visible: boolean,
  primaryLabel: string,
  translateMenuLabel: string,
  doNotTranslateLabel: string,
  hideLabel: string
};

export type TranslationModel = {
  getState: () => TranslationModelState,
  subscribe: (listener: (state: TranslationModelState) => void) => () => void,
  setPeerId: (peerId: PeerId) => void,
  toggleTranslation: () => Promise<void>,
  selectLanguage: () => Promise<void>,
  addDoNotTranslate: () => Promise<void>,
  hide: () => Promise<void>,
  dispose: () => void
};

function createEmptySnapshot(adapter: TranslationModelAdapter): TranslationPeerSnapshot {
  return {
    peerLanguage: undefined,
    language: adapter.getDefaultLanguage(),
    enabled: false,
    canTranslate: false,
    shouldShow: false,
    premium: false
  };
}

export function createTranslationModel(adapter: TranslationModelAdapter): TranslationModel {
  let peerId = 0 as PeerId;
  let peerHandle: TranslationPeerHandle | undefined;
  let removeLanguageListener: (() => void) | undefined;
  let hiddenByAction = false;
  let disposed = false;
  let state: TranslationModelState;
  const listeners = new Set<(state: TranslationModelState) => void>();

  const buildState = (snapshot: TranslationPeerSnapshot): TranslationModelState => {
    const languageLabel = adapter.translate(`Language.${snapshot.language}` as LangPackKey);
    const peerLanguageLabel = snapshot.peerLanguage ?
      adapter.translate(`Language.${snapshot.peerLanguage}` as LangPackKey) :
      languageLabel;

    return {
      ...snapshot,
      peerId,
      visible: snapshot.shouldShow === true && !hiddenByAction,
      primaryLabel: snapshot.enabled ?
        adapter.translate('ShowOriginalButton') :
        adapter.translate('TranslateToButton', [languageLabel]),
      translateMenuLabel: adapter.translate('Chat.Translate.Menu.To'),
      doNotTranslateLabel: adapter.translate('DoNotTranslateLanguage', [peerLanguageLabel]),
      hideLabel: adapter.translate('Hide')
    };
  };

  const refresh = (resetActionHidden = true) => {
    if(disposed) {
      return;
    }

    const snapshot = peerHandle?.getSnapshot() || createEmptySnapshot(adapter);
    if(resetActionHidden && snapshot.shouldShow === true) {
      hiddenByAction = false;
    }

    state = buildState(snapshot);
    listeners.forEach((listener) => listener(state));
  };

  state = buildState(createEmptySnapshot(adapter));
  removeLanguageListener = adapter.subscribeLanguage(refresh);

  return {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },

    setPeerId(nextPeerId) {
      if(peerId === nextPeerId) {
        return;
      }

      peerHandle?.dispose();
      peerId = nextPeerId;
      hiddenByAction = false;
      peerHandle = adapter.createPeerTranslation(peerId, refresh);
      refresh();
    },

    async toggleTranslation() {
      if(!peerHandle) {
        return;
      }

      if(!state.canTranslate) {
        adapter.showPremium();
        return;
      }

      await peerHandle.setEnabled(!state.enabled);
      refresh();
    },

    async selectLanguage() {
      if(!peerHandle || !state.premium) {
        return;
      }

      const language = await adapter.pickLanguage();
      await peerHandle.setLanguage(language);
      refresh();
    },

    async addDoNotTranslate() {
      if(!peerHandle || !state.premium || !state.peerLanguage) {
        return;
      }

      await adapter.addDoNotTranslate(state.peerLanguage);
      hiddenByAction = true;
      refresh(false);
    },

    async hide() {
      if(!peerHandle) {
        return;
      }

      hiddenByAction = true;
      refresh(false);
      await adapter.hidePeer(peerId);
    },

    dispose() {
      if(disposed) {
        return;
      }

      disposed = true;
      removeLanguageListener?.();
      removeLanguageListener = undefined;
      peerHandle?.dispose();
      peerHandle = undefined;
      listeners.clear();
    }
  };
}
