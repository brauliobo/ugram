var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
function createEmptySnapshot(adapter) {
    return {
        peerLanguage: undefined,
        language: adapter.getDefaultLanguage(),
        enabled: false,
        canTranslate: false,
        shouldShow: false,
        premium: false
    };
}
export function createTranslationModel(adapter) {
    let peerId = 0;
    let peerHandle;
    let removeLanguageListener;
    let hiddenByAction = false;
    let disposed = false;
    let state;
    const listeners = new Set();
    const buildState = (snapshot) => {
        const languageLabel = adapter.translate(`Language.${snapshot.language}`);
        const peerLanguageLabel = snapshot.peerLanguage ?
            adapter.translate(`Language.${snapshot.peerLanguage}`) :
            languageLabel;
        return Object.assign(Object.assign({}, snapshot), { peerId, visible: snapshot.shouldShow === true && !hiddenByAction, primaryLabel: snapshot.enabled ?
                adapter.translate('ShowOriginalButton') :
                adapter.translate('TranslateToButton', [languageLabel]), translateMenuLabel: adapter.translate('Chat.Translate.Menu.To'), doNotTranslateLabel: adapter.translate('DoNotTranslateLanguage', [peerLanguageLabel]), hideLabel: adapter.translate('Hide') });
    };
    const refresh = (resetActionHidden = true) => {
        if (disposed) {
            return;
        }
        const snapshot = (peerHandle === null || peerHandle === void 0 ? void 0 : peerHandle.getSnapshot()) || createEmptySnapshot(adapter);
        if (resetActionHidden && snapshot.shouldShow === true) {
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
            if (peerId === nextPeerId) {
                return;
            }
            peerHandle === null || peerHandle === void 0 ? void 0 : peerHandle.dispose();
            peerId = nextPeerId;
            hiddenByAction = false;
            peerHandle = adapter.createPeerTranslation(peerId, refresh);
            refresh();
        },
        toggleTranslation() {
            return __awaiter(this, void 0, void 0, function* () {
                if (!peerHandle) {
                    return;
                }
                if (!state.canTranslate) {
                    adapter.showPremium();
                    return;
                }
                yield peerHandle.setEnabled(!state.enabled);
                refresh();
            });
        },
        selectLanguage() {
            return __awaiter(this, void 0, void 0, function* () {
                if (!peerHandle || !state.premium) {
                    return;
                }
                const language = yield adapter.pickLanguage();
                yield peerHandle.setLanguage(language);
                refresh();
            });
        },
        addDoNotTranslate() {
            return __awaiter(this, void 0, void 0, function* () {
                if (!peerHandle || !state.premium || !state.peerLanguage) {
                    return;
                }
                yield adapter.addDoNotTranslate(state.peerLanguage);
                hiddenByAction = true;
                refresh(false);
            });
        },
        hide() {
            return __awaiter(this, void 0, void 0, function* () {
                if (!peerHandle) {
                    return;
                }
                hiddenByAction = true;
                refresh(false);
                yield adapter.hidePeer(peerId);
            });
        },
        dispose() {
            if (disposed) {
                return;
            }
            disposed = true;
            removeLanguageListener === null || removeLanguageListener === void 0 ? void 0 : removeLanguageListener();
            removeLanguageListener = undefined;
            peerHandle === null || peerHandle === void 0 ? void 0 : peerHandle.dispose();
            peerHandle = undefined;
            listeners.clear();
        }
    };
}
