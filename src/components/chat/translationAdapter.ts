import {createEffect, createRoot} from 'solid-js';
import {Chat as MTChat} from '@layer';
import type Chat from '@components/chat/chat';
import type {AppManagers} from '@lib/managers';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import type {TranslationModelAdapter, TranslationPeerSnapshot} from '@components/chat/translationModel';
import {pickLanguage} from '@components/chat/translationPicker';
import usePeerTranslation from '@hooks/usePeerTranslation';
import usePremium from '@stores/premium';
import PopupPremium from '@components/popups/premium';
import {toastNew} from '@components/toast';

export function createChatTranslationAdapter(
  chat: Chat,
  managers: AppManagers
): TranslationModelAdapter {
  const settingsAdapter = createAppSettingsAdapter();
  const i18nAdapter = createI18nAdapter();
  const translationManager = createManagerAccess(managers).get('appTranslationsManager');

  return {
    getDefaultLanguage: () => i18nAdapter.getSnapshot().normalizedLanguageCode as TranslatableLanguageISO,

    createPeerTranslation(peerId, onChange) {
      let snapshot: TranslationPeerSnapshot;

      const dispose = createRoot((dispose) => {
        const peerTranslation = usePeerTranslation(peerId);
        const premium = usePremium();

        const update = () => {
          snapshot = {
            peerLanguage: peerTranslation.peerLanguage(),
            language: peerTranslation.language(),
            enabled: peerTranslation.enabled(),
            canTranslate: peerTranslation.canTranslate(),
            shouldShow: peerTranslation.shouldShow(),
            premium: premium()
          };
          onChange();
        };

        createEffect(update);
        update();
        return dispose;
      });

      return {
        getSnapshot: () => snapshot,
        setLanguage: (language) => settingsAdapter.setPath(['translations', 'peers', '' + peerId], language),
        setEnabled: (enabled) => settingsAdapter.setPath(['translations', 'enabledPeers', '' + peerId], enabled ? true : undefined),
        dispose
      };
    },

    subscribeLanguage(onChange) {
      const lifecycle = createAdapterLifecycle();
      i18nAdapter.subscribe(onChange, lifecycle);
      return () => lifecycle.dispose();
    },

    translate: (key, args) => i18nAdapter.t(key, args),
    pickLanguage: () => pickLanguage(false),

    addDoNotTranslate(language) {
      const selected = settingsAdapter.getSnapshot().translations.doNotTranslate;
      if(selected.includes(language)) {
        return;
      }

      return settingsAdapter.setPath(
        ['translations', 'doNotTranslate'],
        [...selected, language]
      );
    },

    async hidePeer(peerId) {
      const peer = chat.peer;
      toastNew({
        langPackKey: peer?._ === 'channel' && (peer as MTChat.channel).pFlags.broadcast ?
          'TranslationBarHiddenChannel' :
          'TranslationBarHidden'
      });
      await translationManager.togglePeerTranslations(peerId, true);
    },

    showPremium: () => PopupPremium.show({feature: 'translations'})
  };
}
