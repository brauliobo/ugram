var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import hasRights from '@appManagers/utils/chats/hasRights';
function isChannel(chat) {
    return chat._ === 'channel';
}
function channelFullHiddenPrehistory(chatFull) {
    return (chatFull === null || chatFull === void 0 ? void 0 : chatFull._) === 'channelFull' && !!chatFull.pFlags.hidden_prehistory;
}
export function canSaveEditChat(snapshot) {
    if (!snapshot.chat || !snapshot.chatFull || snapshot.isSaving || !snapshot.title.trim())
        return false;
    return snapshot.title !== snapshot.chat.title || snapshot.about !== (snapshot.chatFull.about || '');
}
export function createEditChatController(options) {
    const listeners = new Set();
    let disposed = false;
    let isLoading = false;
    let isSaving = false;
    let status = 'loading';
    let chat;
    let chatFull;
    let title = '';
    let about = '';
    let isBroadcastValue = false;
    let topics = false;
    let autotranslation = false;
    let signatures = false;
    let signatureProfiles = false;
    let chatHistory = false;
    let error;
    const getSnapshot = () => {
        const currentChat = chat;
        const channel = (currentChat === null || currentChat === void 0 ? void 0 : currentChat._) === 'channel' ? currentChat : undefined;
        const isAdmin = !!currentChat && hasRights(currentChat, 'just_admin');
        const canChangeInfo = !!currentChat && hasRights(currentChat, 'change_info');
        const canChangeType = !!currentChat && hasRights(currentChat, 'change_type');
        const canManageInviteLinks = !!currentChat && hasRights(currentChat, 'invite_links');
        const canDeleteChat = !!currentChat && hasRights(currentChat, 'delete_chat');
        const canInviteUsers = !!currentChat && hasRights(currentChat, 'invite_users');
        const isForum = !!(channel === null || channel === void 0 ? void 0 : channel.pFlags.forum);
        const showTopics = !!currentChat &&
            hasRights(currentChat, 'toggle_forum') &&
            !isBroadcastValue &&
            (isForum || (((channel === null || channel === void 0 ? void 0 : channel.participants_count) || 0) > 0));
        return {
            status,
            isLoading,
            isSaving,
            chatId: options.payload.chatId,
            chat: currentChat,
            chatFull,
            title,
            about,
            isBroadcast: isBroadcastValue,
            isChannel: !!channel,
            isForum,
            canChangeInfo,
            canChangeType,
            canManageInviteLinks,
            canDeleteChat,
            canInviteUsers,
            isAdmin,
            showTopics,
            topics,
            autotranslation,
            signatures,
            signatureProfiles,
            chatHistory,
            error
        };
    };
    const emit = () => {
        if (disposed)
            return;
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const updateFlags = () => {
        const channel = (chat === null || chat === void 0 ? void 0 : chat._) === 'channel' ? chat : undefined;
        topics = !!(channel === null || channel === void 0 ? void 0 : channel.pFlags.forum);
        autotranslation = !!(channel === null || channel === void 0 ? void 0 : channel.pFlags.autotranslation);
        signatures = !!(channel === null || channel === void 0 ? void 0 : channel.pFlags.signatures);
        signatureProfiles = signatures && !!(channel === null || channel === void 0 ? void 0 : channel.pFlags.signature_profiles);
        chatHistory = !!channel && !channelFullHiddenPrehistory(chatFull);
    };
    const runToggle = (action, revert) => __awaiter(this, void 0, void 0, function* () {
        var _a;
        try {
            yield action();
            emit();
            return true;
        }
        catch (error) {
            revert();
            (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error);
            emit();
            return false;
        }
    });
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        load() {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                if (disposed)
                    return false;
                isLoading = true;
                status = 'loading';
                emit();
                try {
                    const [loadedChat, loadedFull, broadcast] = yield Promise.all([
                        options.managers.appChatsManager.getChat(options.payload.chatId),
                        options.managers.appProfileManager.getChatFull(options.payload.chatId, true),
                        options.managers.appChatsManager.isBroadcast(options.payload.chatId)
                    ]);
                    if (disposed)
                        return false;
                    chat = loadedChat;
                    chatFull = loadedFull;
                    isBroadcastValue = broadcast;
                    title = chat.title;
                    about = chatFull.about || '';
                    updateFlags();
                    isLoading = false;
                    status = 'ready';
                    emit();
                    return true;
                }
                catch (nextError) {
                    error = nextError;
                    isLoading = false;
                    status = 'error';
                    (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, nextError);
                    emit();
                    return false;
                }
            });
        },
        setTitle(value) {
            title = value;
            emit();
        },
        setAbout(value) {
            about = value;
            emit();
        },
        save() {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                const snapshot = getSnapshot();
                if (!canSaveEditChat(snapshot))
                    return false;
                isSaving = true;
                emit();
                try {
                    const saves = [];
                    if (title !== snapshot.chat.title)
                        saves.push(Promise.resolve(options.managers.appChatsManager.editTitle(options.payload.chatId, title)));
                    if (about !== (snapshot.chatFull.about || ''))
                        saves.push(Promise.resolve(options.managers.appChatsManager.editAbout(options.payload.chatId, about)));
                    yield Promise.all(saves);
                    isSaving = false;
                    emit();
                    return true;
                }
                catch (nextError) {
                    isSaving = false;
                    (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, nextError);
                    emit();
                    return false;
                }
            });
        },
        toggleTopics(enabled) {
            return __awaiter(this, void 0, void 0, function* () {
                const previous = topics;
                topics = enabled;
                emit();
                return runToggle(() => Promise.resolve(options.managers.appChatsManager.toggleForum(options.payload.chatId, enabled)), () => topics = previous);
            });
        },
        toggleAutotranslation(enabled) {
            return __awaiter(this, void 0, void 0, function* () {
                const previous = autotranslation;
                autotranslation = enabled;
                emit();
                return runToggle(() => Promise.resolve(options.managers.appChatsManager.toggleAutotranslation(options.payload.chatId, enabled)), () => autotranslation = previous);
            });
        },
        toggleSignatures(enabled, profiles) {
            return __awaiter(this, void 0, void 0, function* () {
                const previous = [signatures, signatureProfiles];
                signatures = enabled;
                signatureProfiles = profiles;
                emit();
                return runToggle(() => Promise.resolve(options.managers.appChatsManager.toggleSignatures(options.payload.chatId, enabled, profiles)), () => {
                    signatures = previous[0];
                    signatureProfiles = previous[1];
                });
            });
        },
        toggleChatHistory(enabled) {
            return __awaiter(this, void 0, void 0, function* () {
                const previous = chatHistory;
                chatHistory = enabled;
                emit();
                return runToggle(() => Promise.resolve(options.managers.appChatsManager.togglePreHistoryHidden(options.payload.chatId, !enabled)), () => chatHistory = previous);
            });
        },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
