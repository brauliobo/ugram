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
        if(disposed)
            return;
        snapshot = Object.assign(Object.assign({}, snapshot), {status: loaded ? 'ready' : 'error', isLoading: false, error});
        (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error);
        emit();
    };
    const updateCurrentSet = async() => {
        const chatFull = await options.managers.appProfileManager.getChatFull(options.payload.chatId);
        if (disposed)
            return;
        snapshot = Object.assign(Object.assign({}, snapshot), { currentSet: getGroupStickerSet(chatFull, isEmoji) });
        emit();
    };
    const updateChat = async() => {
        const chat = await options.managers.appChatsManager.getChat(options.payload.chatId);
        if (disposed)
            return;
        snapshot = Object.assign(Object.assign({}, snapshot), { chat });
        emit();
    };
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
    const load = async() => {
        var _a;
        if(disposed)
            return false;
        if(!loaded) {
            snapshot = Object.assign(Object.assign({}, snapshot), {status: 'loading', isLoading: true, error: undefined});
            emit();
        } else if(snapshot.error !== undefined) {
            snapshot = Object.assign(Object.assign({}, snapshot), {error: undefined});
            emit();
        }
        try {
            const [chatFull, chat, appConfig, allStickers] = await Promise.all([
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
    };
    const setQuery = (value) => {
        if(disposed)
            return;
        searchRequestId++;
        if(searchTimer)
            clearTimeout(searchTimer);
        const shortName = extractStickerSetShortName(value);
        if(!shortName) {
            snapshot = {
                ...snapshot,
                query: value,
                foundSet: undefined,
                searching: false,
                searchFinished: false
            };
            emit();
            return;
        }
        const requestId = searchRequestId;
        snapshot = {
            ...snapshot,
            query: value,
            searching: true,
            searchFinished: false
        };
        emit();
        searchTimer = setTimeout(async() => {
            try {
                const stickerSet = await options.managers.appStickersManager.getStickerSet(shortName);
                if(disposed || requestId !== searchRequestId)
                    return;
                const set = stickerSet?.set;
                snapshot = {
                    ...snapshot,
                    foundSet: set && !!set.pFlags?.emojis === isEmoji ? set : undefined,
                    searching: false,
                    searchFinished: true
                };
                emit();
            } catch(error) {
                if(disposed || requestId !== searchRequestId)
                    return;
                snapshot = {
                    ...snapshot,
                    foundSet: undefined,
                    searching: false,
                    searchFinished: true
                };
                options.onError?.(error);
                emit();
            }
        }, SEARCH_DEBOUNCE);
    };
    const applySet = async(set) => {
        var _a, _b;
        if (disposed)
            return 'disposed';
        const requiredLevel = (_a = snapshot.appConfig.group_emoji_stickers_level_min) !== null && _a !== void 0 ? _a : 0;
        const chatLevel = snapshot.chat && 'level' in snapshot.chat ? snapshot.chat.level || 0 : 0;
        if (set && isEmoji && chatLevel < requiredLevel)
            return 'level-required';
        try {
            await options.managers.appChatsManager.setGroupStickerSet(options.payload.chatId, set, isEmoji);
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
    };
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
