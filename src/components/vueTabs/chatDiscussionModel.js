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
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import { createAdapterLifecycle } from '@/vue/adapters/lifecycle';
import { subscribeToRootScopeEvent } from '@/vue/adapters/rootScope';
function peerKey(peerId) {
    return String(peerId);
}
function isChangeInfoAllowed(chat) {
    return chat._ !== 'chatEmpty' && hasRights(chat, 'change_info');
}
function getChatTitle(chat) {
    return 'title' in chat ? chat.title : undefined;
}
function createRow(chat) {
    return {
        chat,
        chatId: chat.id,
        peerId: chat.id.toPeerId(true),
        username: getPeerActiveUsernames(chat)[0]
    };
}
function hasRow(rows, chatId) {
    return rows.some((row) => row.chatId === chatId);
}
function hasHiddenPrehistory(chatFull) {
    var _a;
    return chatFull._ === 'chatFull' || (chatFull._ === 'channelFull' && !!((_a = chatFull.pFlags) === null || _a === void 0 ? void 0 : _a.hidden_prehistory));
}
export function createChatDiscussionController(options) {
    const lifecycle = createAdapterLifecycle();
    const listeners = new Set();
    let disposed = false;
    let loaded = false;
    let sourceChat;
    let rows = [];
    let linkedChatId = options.payload.linkedChatId;
    let busyAction;
    let snapshot = {
        status: 'loading',
        isLoading: true,
        isBroadcast: false,
        canChangeInfo: false,
        chatTitle: undefined,
        linkedChatId,
        rows: []
    };
    const emit = () => {
        if (disposed)
            return;
        snapshot = Object.assign(Object.assign({}, snapshot), { linkedChatId, rows: [...rows], busyAction });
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
    const syncReady = () => {
        snapshot = Object.assign(Object.assign({}, snapshot), { status: 'ready', isLoading: false, error: undefined });
        emit();
    };
    const setDiscussionGroup = (chatId, groupId) => {
        const promise = () => Promise.resolve(options.managers.appChatsManager.setDiscussionGroup(chatId, groupId));
        return options.handleChannelsTooMuch ? options.handleChannelsTooMuch(promise) : promise();
    };
    const updateLinkedRow = (chatId) => __awaiter(this, void 0, void 0, function* () {
        if (hasRow(rows, chatId))
            return;
        const chat = yield options.managers.appChatsManager.getChat(chatId);
        if (disposed)
            return;
        rows = [...rows, createRow(chat)];
    });
    const onDialogMigrate = ({ migrateFrom, migrateTo }) => {
        if (disposed)
            return;
        const index = rows.findIndex((row) => peerKey(row.peerId) === peerKey(migrateFrom));
        if (index === -1)
            return;
        const previousChatId = rows[index].chatId;
        const migratedChatId = migrateTo.toChatId();
        rows = [...rows.slice(0, index), Object.assign(Object.assign({}, rows[index]), { chatId: migratedChatId, peerId: migrateTo }), ...rows.slice(index + 1)];
        if (linkedChatId === previousChatId) {
            linkedChatId = migratedChatId;
        }
        emit();
    };
    const onChatFullUpdate = (updatedChatId) => __awaiter(this, void 0, void 0, function* () {
        if (disposed || !loaded || !snapshot.isBroadcast || updatedChatId !== options.payload.chatId)
            return;
        try {
            const channelFull = yield options.managers.appProfileManager.getChannelFull(updatedChatId);
            if (disposed)
                return;
            linkedChatId = channelFull.linked_chat_id;
            if (linkedChatId)
                yield updateLinkedRow(linkedChatId);
            syncReady();
        }
        catch (error) {
            reportError(error);
        }
    });
    subscribeToRootScopeEvent('dialog_migrate', onDialogMigrate, lifecycle, options.eventSource);
    subscribeToRootScopeEvent('chat_full_update', onChatFullUpdate, lifecycle, options.eventSource);
    const load = () => __awaiter(this, void 0, void 0, function* () {
        if (disposed)
            return false;
        snapshot = Object.assign(Object.assign({}, snapshot), { status: 'loading', isLoading: true, error: undefined });
        emit();
        try {
            const [isBroadcast, chat, linkedChat] = yield Promise.all([
                options.managers.appChatsManager.isBroadcast(options.payload.chatId),
                options.managers.appChatsManager.getChat(options.payload.chatId),
                linkedChatId ? options.managers.appChatsManager.getChat(linkedChatId) : Promise.resolve(undefined)
            ]);
            if (disposed)
                return false;
            const groups = isBroadcast ? yield options.managers.appChatsManager.getGroupsForDiscussion() : [];
            if (disposed)
                return false;
            sourceChat = chat;
            rows = groups.map(createRow);
            if (linkedChat && !hasRow(rows, linkedChat.id))
                rows = [...rows, createRow(linkedChat)];
            loaded = true;
            snapshot = Object.assign(Object.assign({}, snapshot), { status: 'ready', isLoading: false, isBroadcast, canChangeInfo: isChangeInfoAllowed(chat), chatTitle: getChatTitle(chat), error: undefined });
            emit();
            return true;
        }
        catch (error) {
            reportError(error);
            return false;
        }
    });
    const link = (groupId) => __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        if (disposed || !loaded || !snapshot.isBroadcast || linkedChatId || busyAction)
            return 'cancelled';
        busyAction = 'link';
        emit();
        try {
            if (yield options.managers.appChatsManager.isForum(groupId))
                return 'forbidden';
            const [isPublicGroup, isPublicChannel, groupChatFull] = yield Promise.all([
                options.managers.appChatsManager.isPublic(groupId),
                options.managers.appChatsManager.isPublic(options.payload.chatId),
                options.managers.appProfileManager.getChatFull(groupId)
            ]);
            if (disposed)
                return 'cancelled';
            const confirmed = (_b = yield ((_a = options.confirmLink) === null || _a === void 0 ? void 0 : _a.call(options, {
                chatId: options.payload.chatId,
                groupId,
                isPublicChannel,
                isPublicGroup,
                hasHiddenPrehistory: hasHiddenPrehistory(groupChatFull)
            }))) !== null && _b !== void 0 ? _b : true;
            if (!confirmed || disposed)
                return 'cancelled';
            yield setDiscussionGroup(options.payload.chatId, groupId);
            if (disposed)
                return 'cancelled';
            linkedChatId = groupId;
            snapshot = Object.assign(Object.assign({}, snapshot), { error: undefined, status: 'ready' });
            return 'linked';
        }
        catch (error) {
            reportError(error);
            return 'failed';
        }
        finally {
            busyAction = undefined;
            emit();
        }
    });
    const unlink = () => __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        if (disposed || !loaded || !linkedChatId || busyAction)
            return false;
        const previousLinkedChatId = linkedChatId;
        busyAction = 'unlink';
        emit();
        try {
            const confirmed = (_b = yield ((_a = options.confirmUnlink) === null || _a === void 0 ? void 0 : _a.call(options, {
                chatId: options.payload.chatId,
                linkedChatId: previousLinkedChatId,
                isBroadcast: snapshot.isBroadcast
            }))) !== null && _b !== void 0 ? _b : true;
            if (!confirmed || disposed)
                return false;
            yield setDiscussionGroup(snapshot.isBroadcast ? options.payload.chatId : previousLinkedChatId, undefined);
            if (disposed)
                return false;
            if (!snapshot.isBroadcast) {
                (_c = options.close) === null || _c === void 0 ? void 0 : _c.call(options);
                return true;
            }
            linkedChatId = undefined;
            snapshot = Object.assign(Object.assign({}, snapshot), { error: undefined, status: 'ready' });
            return true;
        }
        catch (error) {
            reportError(error);
            if (!snapshot.isBroadcast)
                (_d = options.close) === null || _d === void 0 ? void 0 : _d.call(options);
            return false;
        }
        finally {
            busyAction = undefined;
            emit();
        }
    });
    const createGroup = () => __awaiter(this, void 0, void 0, function* () {
        if (disposed || !loaded || !snapshot.isBroadcast || linkedChatId || !snapshot.canChangeInfo || busyAction || !options.createGroup) {
            return false;
        }
        busyAction = 'create';
        emit();
        try {
            const title = options.getChatTitle ?
                yield options.getChatTitle(options.payload.chatId) :
                `${sourceChat ? getChatTitle(sourceChat) || '' : ''} Chat`;
            if (disposed)
                return false;
            yield options.createGroup({
                title,
                onCreated: (newChatId) => __awaiter(this, void 0, void 0, function* () {
                    var _a;
                    if (disposed)
                        return;
                    (_a = options.removeFromHistory) === null || _a === void 0 ? void 0 : _a.call(options);
                    busyAction = 'link';
                    emit();
                    try {
                        yield setDiscussionGroup(options.payload.chatId, newChatId);
                        if (disposed)
                            return;
                        linkedChatId = newChatId;
                        yield updateLinkedRow(newChatId);
                        snapshot = Object.assign(Object.assign({}, snapshot), { error: undefined, status: 'ready' });
                    }
                    catch (error) {
                        reportError(error);
                        throw error;
                    }
                    finally {
                        busyAction = undefined;
                        emit();
                    }
                })
            });
            return true;
        }
        catch (error) {
            if (!snapshot.error)
                reportError(error);
            return false;
        }
        finally {
            busyAction = undefined;
            emit();
        }
    });
    return {
        getSnapshot: () => snapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(snapshot);
            return () => listeners.delete(listener);
        },
        load,
        link,
        unlink,
        createGroup,
        dispose() {
            if (disposed)
                return;
            disposed = true;
            lifecycle.dispose();
            listeners.clear();
        }
    };
}
