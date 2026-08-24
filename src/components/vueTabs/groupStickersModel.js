var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import getGroupStickerSet from '@appManagers/utils/chats/getGroupStickerSet';
const SEARCH_DEBOUNCE = 300;
export function extractStickerSetShortName(value) {
    const trimmed = value.trim();
    const match = /(?:^|\/)(?:addstickers|addemoji)\/([a-zA-Z0-9_]+)/.exec(trimmed);
    if (match)
        return match[1];
    return /^@?[a-zA-Z0-9_]+$/.test(trimmed) ? trimmed.replace(/^@/, '') : '';
}
function isCurrentSet(currentSet, set) {
    return !!currentSet && !!set && currentSet.id === set.id;
}
export function createGroupStickersController(options) {
    const isEmoji = !!options.payload.isEmoji;
    const listeners = new Set();
    const eventSource = options.eventSource;
    let disposed = false;
    let loaded = false;
    let searchTimer;
    let searchRequestId = 0;
    let snapshot = {
        status: 'loading',
        isLoading: true,
        sets: [],
        appConfig: {},
        query: '',
        searching: false,
        searchFinished: false
    };
    const emit = () => {
        if (disposed)
            return;
        snapshot = Object.assign(Object.assign({}, snapshot), { sets: [...snapshot.sets] });
        listeners.forEach((listener) => listener(snapshot));
    };
    const reportError = (error) => {
        var _a;
        if (disposed)
            return;
        snapshot = Object.assign(Object.assign({}, snapshot), { status: 'error', isLoading: false, error });
        (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error);
        emit();
    };
    const updateCurrentSet = () => __awaiter(this, void 0, void 0, function* () {
        const chatFull = yield options.managers.appProfileManager.getChatFull(options.payload.chatId);
        if (disposed)
            return;
        snapshot = Object.assign(Object.assign({}, snapshot), { currentSet: getGroupStickerSet(chatFull, isEmoji) });
        emit();
    });
    const updateChat = () => __awaiter(this, void 0, void 0, function* () {
        const chat = yield options.managers.appChatsManager.getChat(options.payload.chatId);
        if (disposed)
            return;
        snapshot = Object.assign(Object.assign({}, snapshot), { chat });
        emit();
    });
    const onChatFullUpdate = (chatId) => {
        if (!loaded || chatId !== options.payload.chatId)
            return;
        void updateCurrentSet().catch((error) => reportError(error));
    };
    const onChatUpdate = (chatId) => {
        if (!loaded || chatId !== options.payload.chatId)
            return;
        void updateChat().catch((error) => reportError(error));
    };
    eventSource === null || eventSource === void 0 ? void 0 : eventSource.addEventListener('chat_full_update', onChatFullUpdate);
    eventSource === null || eventSource === void 0 ? void 0 : eventSource.addEventListener('chat_update', onChatUpdate);
    const load = () => __awaiter(this, void 0, void 0, function* () {
        var _a;
        if (disposed)
            return false;
        snapshot = Object.assign(Object.assign({}, snapshot), { status: 'loading', isLoading: true, error: undefined });
        emit();
        try {
            const [chatFull, chat, appConfig, allStickers] = yield Promise.all([
                options.managers.appProfileManager.getChatFull(options.payload.chatId),
                options.managers.appChatsManager.getChat(options.payload.chatId),
                options.managers.getAppConfig(),
                isEmoji ?
                    options.managers.appStickersManager.getEmojiStickers() :
                    options.managers.appStickersManager.getAllStickers()
            ]);
            if (disposed)
                return false;
            loaded = true;
            snapshot = Object.assign(Object.assign({}, snapshot), { status: 'ready', isLoading: false, chat, currentSet: getGroupStickerSet(chatFull, isEmoji), sets: allStickers.sets, appConfig, query: ((_a = getGroupStickerSet(chatFull, isEmoji)) === null || _a === void 0 ? void 0 : _a.short_name) || '', error: undefined });
            emit();
            return true;
        }
        catch (error) {
            reportError(error);
            return false;
        }
    });
    const setQuery = (value) => {
        if (disposed)
            return;
        searchRequestId++;
        if (searchTimer)
            clearTimeout(searchTimer);
        snapshot = Object.assign(Object.assign({}, snapshot), { query: value, foundSet: undefined, searchFinished: false });
        const shortName = extractStickerSetShortName(value);
        if (!shortName) {
            snapshot = Object.assign(Object.assign({}, snapshot), { searching: false });
            emit();
            return;
        }
        const requestId = searchRequestId;
        snapshot = Object.assign(Object.assign({}, snapshot), { searching: true });
        emit();
        searchTimer = setTimeout(() => __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            try {
                const stickerSet = yield options.managers.appStickersManager.getStickerSet(shortName);
                if (disposed || requestId !== searchRequestId)
                    return;
                const set = stickerSet === null || stickerSet === void 0 ? void 0 : stickerSet.set;
                snapshot = Object.assign(Object.assign({}, snapshot), { foundSet: set && !!((_a = set.pFlags) === null || _a === void 0 ? void 0 : _a.emojis) === isEmoji ? set : undefined, searching: false, searchFinished: true });
                emit();
            }
            catch (error) {
                if (disposed || requestId !== searchRequestId)
                    return;
                snapshot = Object.assign(Object.assign({}, snapshot), { searching: false, searchFinished: true });
                (_b = options.onError) === null || _b === void 0 ? void 0 : _b.call(options, error);
                emit();
            }
        }), SEARCH_DEBOUNCE);
    };
    const applySet = (set) => __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        if (disposed)
            return 'disposed';
        const requiredLevel = (_a = snapshot.appConfig.group_emoji_stickers_level_min) !== null && _a !== void 0 ? _a : 0;
        const chatLevel = snapshot.chat && 'level' in snapshot.chat ? snapshot.chat.level || 0 : 0;
        if (set && isEmoji && chatLevel < requiredLevel)
            return 'level-required';
        try {
            yield options.managers.appChatsManager.setGroupStickerSet(options.payload.chatId, set, isEmoji);
            if (disposed)
                return 'disposed';
            const nextQuery = (set === null || set === void 0 ? void 0 : set.short_name) || '';
            snapshot = Object.assign(Object.assign({}, snapshot), { currentSet: set, query: snapshot.query });
            emit();
            if (extractStickerSetShortName(snapshot.query) !== nextQuery)
                setQuery(nextQuery);
            return 'applied';
        }
        catch (error) {
            (_b = options.onError) === null || _b === void 0 ? void 0 : _b.call(options, error);
            return 'failed';
        }
    });
    return {
        getSnapshot: () => snapshot,
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        load,
        setQuery,
        applySet,
        dispose() {
            if (disposed)
                return;
            disposed = true;
            searchRequestId++;
            if (searchTimer)
                clearTimeout(searchTimer);
            eventSource === null || eventSource === void 0 ? void 0 : eventSource.removeEventListener('chat_full_update', onChatFullUpdate);
            eventSource === null || eventSource === void 0 ? void 0 : eventSource.removeEventListener('chat_update', onChatUpdate);
            listeners.clear();
        }
    };
}
export function isGroupStickerSetCurrent(currentSet, set) {
    return isCurrentSet(currentSet, set);
}
