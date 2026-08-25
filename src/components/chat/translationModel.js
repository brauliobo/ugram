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
        async toggleTranslation() {
            if (!peerHandle) {
                return;
            }
            if (!state.canTranslate) {
                adapter.showPremium();
                return;
            }
            await peerHandle.setEnabled(!state.enabled);
            refresh();
        },
        async selectLanguage() {
            if (!peerHandle || !state.premium) {
                return;
            }
            const language = await adapter.pickLanguage();
            await peerHandle.setLanguage(language);
            refresh();
        },
        async addDoNotTranslate() {
            if (!peerHandle || !state.premium || !state.peerLanguage) {
                return;
            }
            await adapter.addDoNotTranslate(state.peerLanguage);
            hiddenByAction = true;
            refresh(false);
        },
        async hide() {
            if (!peerHandle) {
                return;
            }
            hiddenByAction = true;
            refresh(false);
            await adapter.hidePeer(peerId);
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
