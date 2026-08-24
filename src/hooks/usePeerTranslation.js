import { useFullPeer } from '@stores/fullPeers';
import { createEffect, createMemo } from 'solid-js';
import usePeerLanguage from '@stores/peerLanguage';
import useDynamicCachedValue from '@helpers/solid/useDynamicCachedValue';
import useLanguageSnapshot from '@helpers/solid/useLanguageSnapshot';
import usePremium from '@stores/premium';
import { useAppSettings } from '@stores/appSettings';
import { usePeer } from '@stores/peers';
import { useAppState } from '@stores/appState';
function _usePeerTranslation(peerId) {
    const [appSettings, setAppSettings] = useAppSettings();
    const [appState] = useAppState();
    const fullPeer = useFullPeer(peerId);
    const peer = usePeer(() => peerId);
    const peerLanguage = usePeerLanguage(() => peerId, true);
    const languageSnapshot = useLanguageSnapshot();
    const isPremium = usePremium();
    const areTranslationsAvailable = (manual) => {
        if (appState.appConfig.freeze_since_date) {
            return false;
        }
        const appConfig = appState === null || appState === void 0 ? void 0 : appState.appConfig;
        if ((manual ? appConfig === null || appConfig === void 0 ? void 0 : appConfig.translations_manual_enabled : appConfig === null || appConfig === void 0 ? void 0 : appConfig.translations_auto_enabled) !== 'enabled') {
            return false;
        }
        return true;
    };
    const canTranslate = (manual) => {
        if (!areTranslationsAvailable(manual)) {
            return false;
        }
        if (manual) {
            return true;
        }
        return isPremium() || (!!peer() && !!peer().pFlags.autotranslation);
    };
    const shouldShow = createMemo(() => {
        if (!canTranslate() || !peerLanguage() || !appSettings.translations.enabled) {
            return;
        }
        const _fullPeer = fullPeer();
        if ((!_fullPeer || ('pFlags' in _fullPeer && _fullPeer.pFlags.translations_disabled)) ||
            appSettings.translations.doNotTranslate.includes(peerLanguage())) {
            return false;
        }
        return true;
    });
    const ret = {
        peerLanguage,
        language: () => (appSettings.translations.peers[peerId] || languageSnapshot().normalizedLanguageCode),
        setLanguage: (lang) => setAppSettings('translations', 'peers', peerId, lang),
        enabled: createMemo(() => !!(canTranslate() && appSettings.translations.enabled && appSettings.translations.enabledPeers[peerId]) && shouldShow()),
        toggle: (enabled) => setAppSettings('translations', 'enabledPeers', peerId, enabled ? true : undefined),
        shouldShow,
        canTranslate,
        areTranslationsAvailable
    };
    createEffect(() => {
        if (ret.shouldShow() === false && ret.enabled()) {
            ret.toggle(false);
        }
    });
    return ret;
}
export default function usePeerTranslation(peerId) {
    return useDynamicCachedValue(() => usePeerTranslation.name + '-' + peerId, () => _usePeerTranslation(peerId))();
}
