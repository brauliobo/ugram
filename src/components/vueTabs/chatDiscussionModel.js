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
        if(disposed)
            return;
        snapshot = Object.assign(Object.assign({}, snapshot), {status: loaded ? 'ready' : 'error', isLoading: false, error});
        options.onError(error);
        emit();
    };
    const syncReady = () => {
        snapshot = Object.assign(Object.assign({}, snapshot), { status: 'ready', isLoading: false, error: undefined });
        emit();
    };
    const setDiscussionGroup = (chatId, groupId) => {
        const promise = () => Promise.resolve(backend.channels.setDiscussionGroup(chatId.toPeerId(true), groupId?.toPeerId(true)));
        return options.handleChannelsTooMuch(promise);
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
    subscribeToRootScopeEvent(BACKEND_EVENTS.DIALOG_MIGRATE, onDialogMigrate, lifecycle);
    subscribeToRootScopeEvent(BACKEND_EVENTS.CHAT_FULL_UPDATE, onChatFullUpdate, lifecycle);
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
            const confirmed = await options.confirmLink({
                chatId: options.payload.chatId,
                groupId,
                isPublicChannel,
                isPublicGroup,
                hasHiddenPrehistory: hasHiddenPrehistory(groupChatFull)
            });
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
        if (disposed || !loaded || !linkedChatId || busyAction)
            return false;
        const previousLinkedChatId = linkedChatId;
        busyAction = 'unlink';
        emit();
        try {
            const confirmed = await options.confirmUnlink({
                chatId: options.payload.chatId,
                linkedChatId: previousLinkedChatId,
                isBroadcast: snapshot.isBroadcast
            });
            if (!confirmed || disposed)
                return false;
            await setDiscussionGroup(snapshot.isBroadcast ? options.payload.chatId : previousLinkedChatId, undefined);
            if (disposed)
                return false;
            if (!snapshot.isBroadcast) {
                options.close();
                return true;
            }
            linkedChatId = undefined;
            snapshot = Object.assign(Object.assign({}, snapshot), { error: undefined, status: 'ready' });
            return true;
        }
        catch (error) {
            reportError(error);
            if (!snapshot.isBroadcast)
                options.close();
            return false;
        }
        finally {
            busyAction = undefined;
            emit();
        }
    };
    const createGroup = async() => {
        if (disposed || !loaded || !snapshot.isBroadcast || linkedChatId || !snapshot.canChangeInfo || busyAction) {
            return false;
        }
        busyAction = 'create';
        emit();
        try {
            const title = `${sourceChat ? getChatTitle(sourceChat) || '' : ''} Chat`;
            if (disposed)
                return false;
            await options.createGroup({
                title,
                onCreated: async(newChatId) => {
                    if (disposed)
                        return;
                    options.removeFromHistory();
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
