var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createRoot } from 'solid-js';
import { createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { pickLanguage } from '@components/chat/translationPicker';
import usePeerTranslation from '@hooks/usePeerTranslation';
import usePremium from '@stores/premium';
import PopupPremium from '@components/popups/premium';
import { toastNew } from '@components/toast';
export function createChatTranslationAdapter(chat, managers) {
    const settingsAdapter = createAppSettingsAdapter();
    const i18nAdapter = createI18nAdapter();
    const translationManager = createManagerAccess(managers).get('appTranslationsManager');
    return {
        getDefaultLanguage: () => i18nAdapter.getSnapshot().normalizedLanguageCode,
        createPeerTranslation(peerId, onChange) {
            let snapshot;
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
            if (selected.includes(language)) {
                return;
            }
            return settingsAdapter.setPath(['translations', 'doNotTranslate'], [...selected, language]);
        },
        hidePeer(peerId) {
            return __awaiter(this, void 0, void 0, function* () {
                const peer = chat.peer;
                toastNew({
                    langPackKey: (peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && peer.pFlags.broadcast ?
                        'TranslationBarHiddenChannel' :
                        'TranslationBarHidden'
                });
                yield translationManager.togglePeerTranslations(peerId, true);
            });
        },
        showPremium: () => PopupPremium.show({ feature: 'translations' })
    };
}
