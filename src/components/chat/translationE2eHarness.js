var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { mountTranslationPlate } from '@components/chat/translationVue';
import { createTranslationModel } from '@components/chat/translationModel';
import {createPeerTranslationController} from '@hooks/usePeerTranslation';
const PEER_ID = 1;
export function mountChatTranslationPlateE2E() {
    const host = document.createElement('div');
    host.id = 'chat-translation-vue-e2e-host';
    host.dataset.vueMountOwner = 'translation-e2e';
    document.body.append(host);
    let fullPeer = {pFlags: {}};
    let settings = {
        translations: {
            doNotTranslate: [],
            enabled: true,
            enabledPeers: {},
            peers: {}
        }
    };
    const listeners = new Map();
    const subscribe = (name, listener) => {
        const values = listeners.get(name) || new Set();
        values.add(listener);
        listeners.set(name, values);
        return () => values.delete(listener);
    };
    const emit = (name, value) => listeners.get(name)?.forEach((listener) => listener(value));
    const sources = {
        getAvailability: () => ({autoTranslate: true, manualTranslate: true}),
        getFreeze: () => undefined,
        getFullPeer: () => fullPeer,
        getLanguageSnapshot: () => ({normalizedLanguageCode: 'en'}),
        getPeer: () => ({pFlags: {}}),
        getPeerLanguage: () => 'es',
        getPremium: () => true,
        getSettings: () => settings,
        setSetting(path, value) {
            const [, key, peerId] = path;
            settings = {
                ...settings,
                translations: {
                    ...settings.translations,
                    [key]: peerId === undefined ? value : {...settings.translations[key], [peerId]: value}
                }
            };
            emit('settings');
        },
        subscribeSessionConfig: (listener) => subscribe('sessionConfig', listener),
        subscribeFullPeer: (_peerId, listener) => subscribe('fullPeer', listener),
        subscribeLanguage: (listener) => subscribe('language', listener),
        subscribePeer: (listener) => subscribe('peer', listener),
        subscribePeerLanguage: (listener) => subscribe('peerLanguage', listener),
        subscribePremium: (listener) => subscribe('premium', listener),
        subscribeSettings: (listener) => subscribe('settings', listener)
    };
    const peerTranslation = createPeerTranslationController(PEER_ID, sources);
    const adapter = {
        getDefaultLanguage: () => 'en',
        createPeerTranslation: (_peerId, onChange) => {
            const unsubscribe = peerTranslation.subscribe(onChange);
            return {
                getSnapshot: () => ({...peerTranslation.getSnapshot(), premium: true}),
                setLanguage: peerTranslation.setLanguage,
                setEnabled: peerTranslation.toggle,
                dispose: unsubscribe
            };
        },
        subscribeLanguage: () => () => { },
        translate: (key, args) => {
            const labels = {
                'Language.en': 'English',
                'Language.de': 'German',
                'Language.es': 'Spanish',
                'Chat.Translate.Menu.To': 'Translate to',
                DoNotTranslateLanguage: 'Do not translate {0}',
                Hide: 'Hide',
                ShowOriginalButton: 'Show original',
                TranslateToButton: 'Translate to {0}'
            };
            return (labels[key] || key).replace('{0}', String((args === null || args === void 0 ? void 0 : args[0]) || ''));
        },
        pickLanguage: () => __awaiter(this, void 0, void 0, function* () { return 'de'; }),
        addDoNotTranslate: () => __awaiter(this, void 0, void 0, function* () {
            settings = {
                ...settings,
                translations: {...settings.translations, doNotTranslate: ['es']}
            };
            emit('settings');
        }),
        hidePeer: () => __awaiter(this, void 0, void 0, function* () {
            fullPeer = {pFlags: {translations_disabled: true}};
            emit('fullPeer');
        }),
        showPremium: () => { }
    };
    const model = createTranslationModel(adapter);
    const plate = mountTranslationPlate(model, () => { });
    host.append(plate.container);
    plate.setPeerId(PEER_ID);
    window.__chatTranslationVueE2E = {
        destroy() {
            plate.destroy();
            host.remove();
        }
    };
}
