import {mountTranslationPlate} from '@components/chat/translationVue';
import {createTranslationModel, type TranslationModelAdapter, type TranslationPeerSnapshot} from '@components/chat/translationModel';

const PEER_ID = 1 as PeerId;

export function mountChatTranslationPlateE2E() {
  const host = document.createElement('div');
  host.id = 'chat-translation-vue-e2e-host';
  host.dataset.vueMountOwner = 'translation-e2e';
  document.body.append(host);

  let snapshot: TranslationPeerSnapshot = {
    peerLanguage: 'es',
    language: 'en',
    enabled: false,
    canTranslate: true,
    shouldShow: true,
    premium: true
  };
  let notify = () => {};

  const adapter: TranslationModelAdapter = {
    getDefaultLanguage: () => 'en',
    createPeerTranslation: (_peerId, onChange) => {
      notify = onChange;
      return {
        getSnapshot: () => snapshot,
        setLanguage: async(language) => {
          snapshot = {...snapshot, language};
          notify();
        },
        setEnabled: async(enabled) => {
          snapshot = {...snapshot, enabled};
          notify();
        },
        dispose: () => {}
      };
    },
    subscribeLanguage: () => () => {},
    translate: (key, args) => {
      const labels: Record<string, string> = {
        'Language.en': 'English',
        'Language.de': 'German',
        'Language.es': 'Spanish',
        'Chat.Translate.Menu.To': 'Translate to',
        DoNotTranslateLanguage: 'Do not translate {0}',
        Hide: 'Hide',
        ShowOriginalButton: 'Show original',
        TranslateToButton: 'Translate to {0}'
      };
      return (labels[key] || key).replace('{0}', String(args?.[0] || ''));
    },
    pickLanguage: async() => 'de',
    addDoNotTranslate: async() => {
      snapshot = {...snapshot, shouldShow: false};
      notify();
    },
    hidePeer: async() => {
      snapshot = {...snapshot, shouldShow: false};
      notify();
    },
    showPremium: () => {}
  };

  const model = createTranslationModel(adapter);
  const plate = mountTranslationPlate(model, () => {});
  host.append(plate.container);
  plate.setPeerId(PEER_ID);

  (window as any).__chatTranslationVueE2E = {
    destroy() {
      plate.destroy();
      host.remove();
    }
  };
}
