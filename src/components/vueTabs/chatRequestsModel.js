import '@helpers/peerIdPolyfill';
const PAGE_SIZE = 50;
function getUserTitle(user, peerId) {
    if (!user || user._ === 'userEmpty')
        return String(peerId);
    return [user.first_name, user.last_name].filter(Boolean).join(' ') || String(peerId);
}
function getUserUsername(user) {
    return user && user._ !== 'userEmpty' ? user.username : undefined;
}
function createRow(importer, users) {
    const peerId = importer.user_id.toPeerId(false);
    const user = users.find((candidate) => String(candidate.id) === String(importer.user_id));
    return {
        peerId,
        title: getUserTitle(user, peerId),
        username: getUserUsername(user),
        date: importer.date
    };
}
export function createChatRequestsController(options) {
    const listeners = new Set();
    let rows = [];
    let isLoading = false;
    let isEnd = false;
    let query = '';
    let actionPeerId;
    let changedLength = 0;
    let disposed = false;
    let generation = 0;
    let queuedLoad = false;
    const getSnapshot = () => ({
        rows,
        isLoading,
        isEnd,
        query,
        actionPeerId
    });
    const emit = () => {
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const load = async(nextQuery = query) => {
        var _a;
        if (disposed)
            return false;
        if (nextQuery !== query) {
            query = nextQuery;
            rows = [];
            isEnd = false;
            generation++;
            emit();
        }
        if (isLoading) {
            queuedLoad = true;
            return false;
        }
        if (isEnd)
            return false;
        const requestGeneration = generation;
        const lastRow = rows[rows.length - 1];
        isLoading = true;
        emit();
        try {
            const result = await options.managers.appChatInvitesManager.getChatInviteImporters({
                chatId: options.chatId,
                limit: PAGE_SIZE,
                offsetDate: lastRow === null || lastRow === void 0 ? void 0 : lastRow.date,
                offsetUserId: lastRow === null || lastRow === void 0 ? void 0 : lastRow.peerId,
                q: query,
                requested: true
            });
            if (disposed || requestGeneration !== generation)
                return false;
            rows = rows.concat(result.importers.map((importer) => createRow(importer, result.users)));
            isEnd = result.importers.length < PAGE_SIZE;
            return true;
        }
        catch (error) {
            (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error);
            return false;
        }
        finally {
            isLoading = false;
            emit();
            if (queuedLoad && !disposed) {
                queuedLoad = false;
                void load(query);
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
        async toggleRequest(peerId, approved) {
                var _a;
                if (disposed || actionPeerId !== undefined || !rows.some((row) => row.peerId === peerId)) {
                    return false;
                }
                actionPeerId = peerId;
                emit();
                try {
                    await options.managers.appChatsManager.hideChatJoinRequest(options.chatId, peerId, approved);
                    rows = rows.filter((row) => row.peerId !== peerId);
                    changedLength++;
                    return true;
                }
                catch (error) {
                    (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error);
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
