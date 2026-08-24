var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import createChatAdministratorsSource from '@components/sidebarRight/tabs/chatAdministratorsSource';
import createCommunityAdministratorsSource from '@components/sidebarRight/tabs/communityAdministratorsSource';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import { isParticipantAdmin } from '@lib/appManagers/utils/chats/isParticipantAdmin';
const defaultSourceFactories = {
    chat: (options) => createChatAdministratorsSource(Object.assign(Object.assign({}, options), { tab: options.tab })),
    community: (options) => createCommunityAdministratorsSource(Object.assign(Object.assign({}, options), { tab: options.tab }))
};
export function createChatAdministratorsController(options) {
    const listeners = new Set();
    const sourceFactories = options.sourceFactories || defaultSourceFactories;
    let snapshot = {
        canAddAdmins: false,
        antiSpamChecked: false,
        antiSpamDisabled: false,
        isLoading: true,
        isReady: false
    };
    let source;
    let selector;
    let disposed = false;
    let started = false;
    const emit = () => {
        listeners.forEach((listener) => listener(snapshot));
    };
    const setSnapshot = (next) => {
        snapshot = Object.assign(Object.assign({}, snapshot), next);
        emit();
    };
    const isAlive = () => !disposed && options.tab.middleware();
    const syncParticipant = (participantId, updatedParticipant) => __awaiter(this, void 0, void 0, function* () {
        if (!isAlive() || !selector)
            return;
        if (!updatedParticipant || !isParticipantAdmin(updatedParticipant)) {
            selector.participants.delete(participantId);
            selector.deletePeerId(participantId);
            return;
        }
        const updatedParticipantId = getParticipantPeerId(updatedParticipant);
        selector.participants.set(updatedParticipantId, updatedParticipant);
        if (!selector.getElementByKey(updatedParticipantId)) {
            yield selector.renderResultsFunc([updatedParticipantId], false);
        }
    });
    const openPermissions = (participantOrPeerId) => {
        if (!source)
            return;
        const participant = typeof participantOrPeerId === 'object' ?
            participantOrPeerId :
            selector === null || selector === void 0 ? void 0 : selector.participants.get(participantOrPeerId);
        const participantId = participant ?
            getParticipantPeerId(participant) :
            participantOrPeerId;
        source.openPermissions({
            participantId,
            participant,
            onUpdated: (updatedParticipant) => syncParticipant(participantId, updatedParticipant)
        });
    };
    const start = () => __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        if (started || disposed)
            return;
        started = true;
        try {
            const sourceOptions = 'communityId' in options.payload ?
                sourceFactories.community({
                    tab: options.tab,
                    communityId: options.payload.communityId
                }) :
                sourceFactories.chat({
                    tab: options.tab,
                    chatId: options.payload.chatId,
                    middleware: options.tab.middleware
                });
            source = yield sourceOptions;
            if (!isAlive())
                return;
            options.tab.container.classList.add('edit-peer-container', 'chat-administrators-container');
            const selectorResult = source.createSelector({
                appendTo: options.tab.content,
                managers: options.tab.managers,
                middleware: options.tab.middleware,
                getSubtitleForElement: options.getSubtitleForElement,
                onSelect: (participantId) => {
                    openPermissions((selector === null || selector === void 0 ? void 0 : selector.participants.get(participantId)) || participantId);
                }
            });
            selector = selectorResult.selector;
            (_a = source.attachSelectorBehavior) === null || _a === void 0 ? void 0 : _a.call(source, selector);
            setSnapshot({
                source,
                selector,
                canAddAdmins: source.canAddAdmins,
                antiSpamChecked: !!((_b = source.antiSpam) === null || _b === void 0 ? void 0 : _b.checked),
                antiSpamDisabled: !!((_c = source.antiSpam) === null || _c === void 0 ? void 0 : _c.disabled),
                isReady: true
            });
            void selectorResult.loadPromise.then(() => {
                if (isAlive())
                    setSnapshot({ isLoading: false });
            });
        }
        catch (error) {
            if (!disposed) {
                setSnapshot({ error, isLoading: false });
                (_d = options.onError) === null || _d === void 0 ? void 0 : _d.call(options, error);
            }
        }
    });
    return {
        start,
        subscribe(listener) {
            listeners.add(listener);
            listener(snapshot);
            return () => listeners.delete(listener);
        },
        getSnapshot: () => snapshot,
        getParticipant: (participantId) => selector === null || selector === void 0 ? void 0 : selector.participants.get(participantId),
        openPermissions,
        openAddAdmin() {
            source === null || source === void 0 ? void 0 : source.openAddAdmin(openPermissions);
        },
        toggleAntiSpam(checked) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                const antiSpam = source === null || source === void 0 ? void 0 : source.antiSpam;
                if (!antiSpam || checked === snapshot.antiSpamChecked || !isAlive())
                    return false;
                const previousChecked = snapshot.antiSpamChecked;
                setSnapshot({ antiSpamChecked: checked });
                try {
                    yield antiSpam.toggle(checked);
                    return true;
                }
                catch (error) {
                    if (!disposed) {
                        setSnapshot({ antiSpamChecked: previousChecked });
                        (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error);
                    }
                    return false;
                }
            });
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            selector === null || selector === void 0 ? void 0 : selector.destroy();
            selector === null || selector === void 0 ? void 0 : selector.container.remove();
            options.tab.container.classList.remove('edit-peer-container', 'chat-administrators-container');
            listeners.clear();
        }
    };
}
