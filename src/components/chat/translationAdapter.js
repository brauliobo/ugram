import { createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
import { pickLanguage } from '@components/chat/translationPicker';
import getPeerTranslation from '@hooks/usePeerTranslation';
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
            const peerTranslation = getPeerTranslation(peerId);
            const premium = usePremium();
            const getSnapshot = () => ({
                ...peerTranslation.getSnapshot(),
                premium: premium()
            });
            const unsubscribeTranslation = peerTranslation.subscribe(onChange);
            const unsubscribePremium = premium.subscribe(onChange);
            return {
                getSnapshot,
                setLanguage: (language) => settingsAdapter.setPath(['translations', 'peers', '' + peerId], language),
                setEnabled: (enabled) => settingsAdapter.setPath(['translations', 'enabledPeers', '' + peerId], enabled ? true : undefined),
                dispose() {
                    unsubscribeTranslation();
                    unsubscribePremium();
                }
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
        async hidePeer(peerId) {
            const peer = chat.peer;
            toastNew({
                langPackKey: (peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && peer.pFlags.broadcast ?
                    'TranslationBarHiddenChannel' :
                    'TranslationBarHidden'
            });
            await translationManager.togglePeerTranslations(peerId, true);
        },
        showPremium: () => PopupPremium.show({ feature: 'translations' })
    };
}
