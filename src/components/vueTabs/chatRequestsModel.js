import '@helpers/peerIdPolyfill';
import {getUserFullName} from '@helpers/peerDisplayName';
import backend from '@backend';
const PAGE_SIZE = 50;
function getUserUsername(user) {
    return user && !backend.model.peer.isEmpty(user) ? user.username : undefined;
}
function createRow(importer, users, requested) {
    const peerId = backend.model.chatInvite.importerPeerId(importer);
    const userId = peerId.toUserId();
    const user = users.find((candidate) => String(candidate.id) === String(userId));
    return {
        peerId,
        title: (user && !backend.model.peer.isEmpty(user) && getUserFullName(user)) || String(peerId),
        username: getUserUsername(user),
        requested,
        date: importer.date
    };
}
export function createChatRequestsController(options) {
    const {chatId, invite, onUpdate} = options;
    const requested = !invite || !!invite.requested;
    const listeners = new Set();
    let rows = [];
    let isLoading = false;
    let isEnd = false;
    let query = '';
    let actionPeerId;
    let total = 0;
    let changedLength = 0;
    let disposed = false;
    let hasLoaded = false;
    let generation = 0;
    let queuedLoad = false;
    let pendingFresh = false;
    const getSnapshot = () => ({
        rows,
        isLoading,
        isEnd,
        query,
        total,
        actionPeerId
    });
    const emit = () => {
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const load = async(nextQuery = query, forceFresh = false) => {
        if(disposed)
            return false;
        const isNewQuery = nextQuery !== query;
        const isFresh = forceFresh || isNewQuery || !hasLoaded;
        if(isNewQuery) {
            query = nextQuery;
            generation++;
        }
        if(isLoading) {
            if(isFresh)
                pendingFresh = true;
            queuedLoad = true;
            if(isNewQuery)
                emit();
            return false;
        }
        if(!isFresh && isEnd)
            return false;
        const requestGeneration = generation;
        const lastRow = isFresh ? undefined : rows[rows.length - 1];
        isLoading = true;
        emit();
        try {
            const result = await backend.invites.getImporters({
                peerId: chatId.toPeerId(true),
                limit: PAGE_SIZE,
                offsetDate: lastRow?.date,
                offsetPeerId: lastRow?.peerId,
                query,
                link: invite?.link,
                requested
            });
            if(disposed || requestGeneration !== generation)
                return false;
            const nextRows = result.items.map((importer) => createRow(importer, result.users, requested));
            rows = isFresh ? nextRows : rows.concat(nextRows);
            total = result.total;
            hasLoaded = true;
            isEnd = result.items.length < PAGE_SIZE;
            return true;
        } catch(error) {
            options.onError?.(error);
            return false;
        } finally {
            isLoading = false;
            emit();
            if(queuedLoad && !disposed) {
                const nextFresh = pendingFresh;
                queuedLoad = false;
                pendingFresh = false;
                void load(query, nextFresh);
            }
        }
    };
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        load,
        loadMore() {
            return load(query);
        },
        async reviewAll(approved) {
            if(disposed || query || isLoading || actionPeerId !== undefined || !rows.length) return;
            actionPeerId = null;
            emit();
            try {
                await backend.invites.reviewAll({peerId: chatId.toPeerId(true), approved, link: invite?.link});
                changedLength += total;
                generation++;
                rows = [];
                total = 0;
                isEnd = true;
                await onUpdate?.({...invite, requested: 0});
            } catch(error) {
                options.onError(error);
            } finally {
                actionPeerId = undefined;
                emit();
            }
        },
        async toggleRequest(peerId, approved) {
                if (disposed || actionPeerId !== undefined || !rows.some((row) => row.peerId === peerId)) {
                    return false;
                }
                actionPeerId = peerId;
                emit();
                try {
                    await backend.invites.reviewJoinRequest({peerId: chatId.toPeerId(true), userPeerId: peerId, approved});
                    rows = rows.filter((row) => row.peerId !== peerId);
                    changedLength++;
                    total--;
                    if(invite) await onUpdate?.({...invite, requested: invite.requested - changedLength});
                    return true;
                }
                catch (error) {
                    options.onError?.(error);
                    return false;
                }
                finally {
                    actionPeerId = undefined;
                    emit();
                }
            },
        getChangedLength: () => changedLength,
        dispose() {
            if (disposed)
                return;
            disposed = true;
            listeners.clear();
        }
    };
}
