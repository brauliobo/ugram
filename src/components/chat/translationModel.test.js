var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createTranslationModel } from '@components/chat/translationModel';
describe('chat translation model', () => {
    it('keeps the controller actions and visibility state behind the adapter boundary', () => __awaiter(void 0, void 0, void 0, function* () {
        let snapshot = {
            peerLanguage: 'es',
            language: 'en',
            enabled: false,
            canTranslate: false,
            shouldShow: true,
            premium: false
        };
        let notify = () => { };
        const setLanguage = vi.fn((language) => __awaiter(void 0, void 0, void 0, function* () {
            snapshot = Object.assign(Object.assign({}, snapshot), { language });
            notify();
        }));
        const setEnabled = vi.fn((enabled) => __awaiter(void 0, void 0, void 0, function* () {
            snapshot = Object.assign(Object.assign({}, snapshot), { enabled });
            notify();
        }));
        const addDoNotTranslate = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { }));
        const hidePeer = vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { }));
        const showPremium = vi.fn();
        const adapter = {
            getDefaultLanguage: () => 'en',
            createPeerTranslation: (_peerId, onChange) => {
                notify = onChange;
                return {
                    getSnapshot: () => snapshot,
                    setLanguage,
                    setEnabled,
                    dispose: vi.fn()
                };
            },
            subscribeLanguage: () => () => { },
            translate: (key, args) => `${key}${(args === null || args === void 0 ? void 0 : args.length) ? `:${args.join(',')}` : ''}`,
            pickLanguage: () => __awaiter(void 0, void 0, void 0, function* () { return 'de'; }),
            addDoNotTranslate,
            hidePeer,
            showPremium
        };
        const model = createTranslationModel(adapter);
        model.setPeerId(1);
        expect(model.getState().visible).toBe(true);
        yield model.toggleTranslation();
        expect(showPremium).toHaveBeenCalledOnce();
        snapshot = Object.assign(Object.assign({}, snapshot), { canTranslate: true, premium: true });
        notify();
        yield model.selectLanguage();
        yield model.toggleTranslation();
        expect(setLanguage).toHaveBeenCalledWith('de');
        expect(setEnabled).toHaveBeenCalledWith(true);
        expect(model.getState().primaryLabel).toContain('ShowOriginalButton');
        yield model.addDoNotTranslate();
        expect(addDoNotTranslate).toHaveBeenCalledWith('es');
        expect(model.getState().visible).toBe(false);
        yield model.hide();
        expect(hidePeer).toHaveBeenCalledWith(1);
        model.dispose();
    }));
});
