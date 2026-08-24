var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
function createDefaultChatSource(options) {
    return __awaiter(this, void 0, void 0, function* () {
        const { default: createSource } = yield import('@components/sidebarRight/tabs/chatRemovedUsersSource');
        return createSource(options);
    });
}
function createDefaultCommunitySource(options) {
    return __awaiter(this, void 0, void 0, function* () {
        const { default: createSource } = yield import('@components/sidebarRight/tabs/communityRemovedUsersSource');
        return createSource(options);
    });
}
const defaultSourceFactories = {
    chat: createDefaultChatSource,
    community: createDefaultCommunitySource
};
export function createRemovedUsersController(options) {
    const listeners = new Set();
    const sourceFactories = options.sourceFactories || defaultSourceFactories;
    let snapshot = {
        canChangePermissions: false,
        isLoading: true,
        isReady: false
    };
    let source;
    let selector;
    let disposed = false;
    let started = false;
    const emit = () => listeners.forEach((listener) => listener(snapshot));
    const setSnapshot = (next) => {
        snapshot = Object.assign(Object.assign({}, snapshot), next);
        emit();
    };
    const isAlive = () => !disposed && options.tab.middleware();
    const start = () => __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        if (started || disposed)
            return;
        started = true;
        try {
            source = 'communityId' in options.payload ?
                yield sourceFactories.community({
                    tab: options.tab,
                    communityId: options.payload.communityId,
                    middleware: options.tab.middleware
                }) :
                yield sourceFactories.chat({
                    tab: options.tab,
                    chatId: options.payload.chatId,
                    middleware: options.tab.middleware
                });
            if (!isAlive())
                return;
            options.tab.container.classList.add('edit-peer-container', 'removed-users-container');
            const result = source.createSelector({
                appendTo: options.tab.content,
                managers: options.tab.managers,
                middleware: options.tab.middleware,
                getSubtitleForElement: options.getSubtitleForElement
            });
            selector = result.selector;
            (_a = selector.scrollable.container.querySelector('.gradient-delimiter')) === null || _a === void 0 ? void 0 : _a.remove();
            source.attachSelectorBehavior(selector);
            setSnapshot({
                source,
                selector,
                canChangePermissions: source.canChangePermissions,
                caption: source.caption,
                isReady: true
            });
            void result.loadPromise.then(() => {
                if (isAlive())
                    setSnapshot({ isLoading: false });
            });
        }
        catch (error) {
            if (!disposed) {
                setSnapshot({ error, isLoading: false });
                (_b = options.onError) === null || _b === void 0 ? void 0 : _b.call(options, error);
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
        openAddParticipant() {
            source === null || source === void 0 ? void 0 : source.openAddParticipant();
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            selector === null || selector === void 0 ? void 0 : selector.destroy();
            selector === null || selector === void 0 ? void 0 : selector.container.remove();
            options.tab.container.classList.remove('edit-peer-container', 'removed-users-container');
            listeners.clear();
        }
    };
}
