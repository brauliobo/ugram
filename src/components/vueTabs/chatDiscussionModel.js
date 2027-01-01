import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {subscribeToRootScopeEvent} from '@/vue/adapters/rootScope';
import backend, {BACKEND_EVENTS} from '@backend';
import {ChatRight, PeerFullKind} from '@backend/model';
function peerKey(peerId) {
    return String(peerId);
}
function isChangeInfoAllowed(chat) {
    return !backend.model.peer.isEmpty(chat) && backend.model.peer.hasRights(chat, ChatRight.CHANGE_INFO);
}
function getChatTitle(chat) {
    return 'title' in chat ? chat.title : undefined;
}
function createRow(chat) {
    return {
        chat,
        chatId: chat.id,
        peerId: chat.id.toPeerId(true),
        username: backend.model.peer.activeUsernames(chat)[0]
    };
}
function hasRow(rows, chatId) {
    return rows.some((row) => row.chatId === chatId);
}
function hasHiddenPrehistory(chatFull) {
    const kind = backend.model.peer.fullKind(chatFull);
    return kind === PeerFullKind.CHAT || (kind === PeerFullKind.CHANNEL && backend.model.peer.hasHiddenPrehistory(chatFull));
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
        if(disposed)
            return;
        snapshot = Object.assign(Object.assign({}, snapshot), {status: loaded ? 'ready' : 'error', isLoading: false, error});
        (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error);
        emit();
    };
    const syncReady = () => {
        snapshot = Object.assign(Object.assign({}, snapshot), { status: 'ready', isLoading: false, error: undefined });
        emit();
    };
    const setDiscussionGroup = (chatId, groupId) => {
        const promise = () => Promise.resolve(backend.channels.setDiscussionGroup(chatId.toPeerId(true), groupId?.toPeerId(true)));
        return options.handleChannelsTooMuch ? options.handleChannelsTooMuch(promise) : promise();
    };
    const updateLinkedRow = async(chatId) => {
        if (hasRow(rows, chatId))
            return;
        const chat = await backend.peers.get(chatId.toPeerId(true));
        if (disposed)
            return;
        rows = [...rows, createRow(chat)];
    };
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
    const onChatFullUpdate = async(updatedChatId) => {
        if (disposed || !loaded || !snapshot.isBroadcast || updatedChatId !== options.payload.chatId)
            return;
        try {
            const channelFull = await backend.profile.getFull({peerId: updatedChatId.toPeerId(true)});
            if (disposed)
                return;
            linkedChatId = backend.model.peer.linkedDiscussionPeerId(channelFull)?.toChatId();
            if (linkedChatId)
                await updateLinkedRow(linkedChatId);
            syncReady();
        }
        catch (error) {
            reportError(error);
        }
    };
    subscribeToRootScopeEvent(BACKEND_EVENTS.DIALOG_MIGRATE, onDialogMigrate, lifecycle, options.eventSource);
    subscribeToRootScopeEvent(BACKEND_EVENTS.CHAT_FULL_UPDATE, onChatFullUpdate, lifecycle, options.eventSource);
    const load = async() => {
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
            const [chat, linkedChat] = await Promise.all([
                backend.peers.get(options.payload.chatId.toPeerId(true)),
                linkedChatId ? backend.peers.get(linkedChatId.toPeerId(true)) : Promise.resolve(undefined)
            ]);
            if (disposed)
                return false;
            const isBroadcast = backend.model.peer.isBroadcastChannel(chat);
            const groups = isBroadcast ? await backend.channels.getDiscussionCandidates() : [];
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
    };
    const link = async(groupId) => {
        var _a, _b;
        if (disposed || !loaded || !snapshot.isBroadcast || linkedChatId || busyAction)
            return 'cancelled';
        busyAction = 'link';
        emit();
        try {
            const group = await backend.peers.get(groupId.toPeerId(true));
            if(backend.model.peer.isForum(group)) return 'forbidden';
            const isPublicGroup = backend.model.peer.activeUsernames(group).length > 0;
            const [channel, groupChatFull] = await Promise.all([
                backend.peers.get(options.payload.chatId.toPeerId(true)),
                backend.profile.getFull({peerId: groupId.toPeerId(true)})
            ]);
            const isPublicChannel = backend.model.peer.activeUsernames(channel).length > 0;
            if (disposed)
                return 'cancelled';
            const confirmed = (_b = await ((_a = options.confirmLink) === null || _a === void 0 ? void 0 : _a.call(options, {
                chatId: options.payload.chatId,
                groupId,
                isPublicChannel,
                isPublicGroup,
                hasHiddenPrehistory: hasHiddenPrehistory(groupChatFull)
            }))) !== null && _b !== void 0 ? _b : true;
            if (!confirmed || disposed)
                return 'cancelled';
            await setDiscussionGroup(options.payload.chatId, groupId);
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
    };
    const unlink = async() => {
        var _a, _b, _c, _d;
        if (disposed || !loaded || !linkedChatId || busyAction)
            return false;
        const previousLinkedChatId = linkedChatId;
        busyAction = 'unlink';
        emit();
        try {
            const confirmed = (_b = await ((_a = options.confirmUnlink) === null || _a === void 0 ? void 0 : _a.call(options, {
                chatId: options.payload.chatId,
                linkedChatId: previousLinkedChatId,
                isBroadcast: snapshot.isBroadcast
            }))) !== null && _b !== void 0 ? _b : true;
            if (!confirmed || disposed)
                return false;
            await setDiscussionGroup(snapshot.isBroadcast ? options.payload.chatId : previousLinkedChatId, undefined);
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
    };
    const createGroup = async() => {
        if (disposed || !loaded || !snapshot.isBroadcast || linkedChatId || !snapshot.canChangeInfo || busyAction || !options.createGroup) {
            return false;
        }
        busyAction = 'create';
        emit();
        try {
            const title = options.getChatTitle ?
                await options.getChatTitle(options.payload.chatId) :
                `${sourceChat ? getChatTitle(sourceChat) || '' : ''} Chat`;
            if (disposed)
                return false;
            await options.createGroup({
                title,
                onCreated: async(newChatId) => {
                    var _a;
                    if (disposed)
                        return;
                    (_a = options.removeFromHistory) === null || _a === void 0 ? void 0 : _a.call(options);
                    busyAction = 'link';
                    emit();
                    try {
                        await setDiscussionGroup(options.payload.chatId, newChatId);
                        if (disposed)
                            return;
                        linkedChatId = newChatId;
                        await updateLinkedRow(newChatId);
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
                }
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
    };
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
