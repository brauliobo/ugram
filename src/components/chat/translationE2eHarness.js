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
const PEER_ID = 1;
export function mountChatTranslationPlateE2E() {
    const host = document.createElement('div');
    host.id = 'chat-translation-vue-e2e-host';
    host.dataset.vueMountOwner = 'translation-e2e';
    document.body.append(host);
    let snapshot = {
        peerLanguage: 'es',
        language: 'en',
        enabled: false,
        canTranslate: true,
        shouldShow: true,
        premium: true
    };
    let notify = () => { };
    const adapter = {
        getDefaultLanguage: () => 'en',
        createPeerTranslation: (_peerId, onChange) => {
            notify = onChange;
            return {
                getSnapshot: () => snapshot,
                setLanguage: (language) => __awaiter(this, void 0, void 0, function* () {
                    snapshot = Object.assign(Object.assign({}, snapshot), { language });
                    notify();
                }),
                setEnabled: (enabled) => __awaiter(this, void 0, void 0, function* () {
                    snapshot = Object.assign(Object.assign({}, snapshot), { enabled });
                    notify();
                }),
                dispose: () => { }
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
            snapshot = Object.assign(Object.assign({}, snapshot), { shouldShow: false });
            notify();
        }),
        hidePeer: () => __awaiter(this, void 0, void 0, function* () {
            snapshot = Object.assign(Object.assign({}, snapshot), { shouldShow: false });
            notify();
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
