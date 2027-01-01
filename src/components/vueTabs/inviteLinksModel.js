import {getUserFullName} from '@helpers/peerDisplayName';
import {inviteTitle, isActiveInvite} from '@components/vueTabs/inviteLinkSharedModel';
import backend from '@backend';
import {PeerFullKind} from '@backend/model';
function peerKey(peerId) {
    return String(peerId);
}
function asChatInvite(value) {
    return backend.model.chatInvite.isExported(value) ? value : undefined;
}
function toRow(invite, revoked) {
    const details = backend.model.chatInvite.linkDetails(invite);
    const joined = details?.usage || 0;
    const requested = invite.requested || 0;
    const now = Math.floor(Date.now() / 1000);
    const expired = !!details?.expiresAt && details.expiresAt <= now;
    const remaining = details?.usageLimit ? Math.max(0, details.usageLimit - joined) : undefined;
    return {
        invite,
        revoked,
        title: inviteTitle(invite),
        joined,
        requested,
        expired,
        remaining
    };
}
function responseInvites(response) {
    return response.invites
        .map((invite) => asChatInvite(invite))
        .filter((invite) => !!invite);
}
function getPrimaryInvite(chat, chatFull, adminId, invites) {
    if (adminId)
        return invites[0];
    if (backend.model.peer.activeUsernames(chat).length || backend.model.peer.fullKind(chatFull) === PeerFullKind.COMMUNITY)
        return undefined;
    return asChatInvite(backend.model.peer.primaryInvite(chatFull));
}
function createImporterRows(importers, users, requested) {
    return importers.map((importer) => {
        const peerId = backend.model.chatInvite.importerPeerId(importer);
        const userId = peerId.toUserId();
        const user = users.find((candidate) => String(candidate.id) === String(userId));
        return {
            peerId,
            title: (user && !backend.model.peer.isEmpty(user) && getUserFullName(user)) || String(peerId),
            username: user && !backend.model.peer.isEmpty(user) ? user.username : undefined,
            date: importer.date,
            requested
        };
    });
}
export function createChatInviteLinksController(options) {
    const listeners = new Set();
    let disposed = false;
    let isLoading = false;
    let isSaving = false;
    let filter = '';
    let chat;
    let primaryInvite;
    let active = [];
    let revoked = [];
    let admins = [];
    let error;
    const getSnapshot = () => ({
        isLoading,
        isSaving,
        filter,
        chat,
        primaryInvite,
        active: active.map((invite) => toRow(invite, false)),
        revoked: revoked.map((invite) => toRow(invite, true)),
        admins,
        error
    });
    const emit = () => {
        if (disposed)
            return;
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const replaceInvite = (previous, next) => {
        const replace = (items) => items.map((invite) => invite.link === previous.link ? next : invite);
        active = replace(active);
        revoked = replace(revoked);
        if ((primaryInvite === null || primaryInvite === void 0 ? void 0 : primaryInvite.link) === previous.link)
            primaryInvite = next;
    };
    const runSave = async(action) => {
        if (disposed || isSaving)
            return undefined;
        isSaving = true;
        emit();
        try {
            return await action();
        }
        finally {
            isSaving = false;
            emit();
        }
    };
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        async load({fresh = false} = {}) {
                var _a;
                if (disposed)
                    return false;
                isLoading = true;
                error = undefined;
                emit();
                try {
                    const p = fresh ? undefined : options.payload.p;
                    const [loadedChat, chatFull, inviteResponse, revokedResponse, adminResponse] = await Promise.all([
                        backend.chats.getChat(options.payload.chatId),
                        (p === null || p === void 0 ? void 0 : p.chatFull) || backend.profile.getFull({ peerId: options.payload.chatId.toPeerId(true) }),
                        (p === null || p === void 0 ? void 0 : p.invites) || backend.invites.list({ peerId: options.payload.chatId.toPeerId(true), adminPeerId: options.payload.adminId }),
                        (p === null || p === void 0 ? void 0 : p.invitesRevoked) || backend.invites.list({ peerId: options.payload.chatId.toPeerId(true), adminPeerId: options.payload.adminId, revoked: true }),
                        options.payload.adminId || !((_a = p) === null || _a === void 0 ? void 0 : _a.adminsInvites) ?
                            (options.payload.adminId ? undefined : backend.invites.getAdmins(options.payload.chatId.toPeerId(true))) :
                            p.adminsInvites
                    ]);
                    if (disposed)
                        return false;
                    chat = loadedChat;
                    const allActive = responseInvites(inviteResponse);
                    const allRevoked = responseInvites(revokedResponse);
                    primaryInvite = getPrimaryInvite(chat, chatFull, options.payload.adminId, allActive);
                    active = allActive.filter((invite) => invite.link !== (primaryInvite === null || primaryInvite === void 0 ? void 0 : primaryInvite.link));
                    revoked = allRevoked;
                    const loadedAdmins = adminResponse || [];
                    const adminPeers = await Promise.all(loadedAdmins.map((admin) => backend.peers.getPeer(admin.peerId)));
                    if (disposed)
                        return false;
                    admins = loadedAdmins.map((admin, index) => ({
                        id: admin.peerId,
                        invitesCount: admin.invitesCount,
                        peer: adminPeers[index]
                    }));
                    isLoading = false;
                    emit();
                    return true;
                }
                catch (nextError) {
                    error = nextError;
                    isLoading = false;
                    emit();
                    return false;
                }
            },
        setFilter(value) {
            filter = value;
            emit();
        },
        getVisibleRows(rows) {
            const query = filter.trim().toLocaleLowerCase();
            if (!query)
                return rows;
            return rows.filter((row) => `${row.title} ${row.invite.link}`.toLocaleLowerCase().includes(query));
        },
        async createInvite(draft) {
                var _a;
                const result = await runSave(() => backend.invites.create({
                    peerId: options.payload.chatId.toPeerId(true),
                    title: draft.title,
                    expireDate: draft.expireDate,
                    usageLimit: draft.usageLimit,
                    requestNeeded: draft.requestNeeded,
                    stars: draft.stars
                }));
                const invite = asChatInvite(result);
                if (invite) {
                    active = [invite, ...active];
                    await ((_a = options.onUpdate) === null || _a === void 0 ? void 0 : _a.call(options, invite));
                    emit();
                }
                return invite;
            },
        async editInvite(previous, draft) {
                var _a;
                const result = await runSave(() => backend.invites.edit({
                    peerId: options.payload.chatId.toPeerId(true),
                    link: previous.link,
                    expireDate: draft.expireDate,
                    usageLimit: draft.usageLimit,
                    requestNeeded: draft.requestNeeded,
                    title: draft.title
                }));
                const invite = asChatInvite(result.invite);
                if (invite) {
                    replaceInvite(previous, invite);
                    await ((_a = options.onUpdate) === null || _a === void 0 ? void 0 : _a.call(options, invite));
                    emit();
                }
                return invite;
            },
        async revokeInvite(invite) {
                var _a;
                const result = await runSave(() => backend.invites.edit({
                    peerId: options.payload.chatId.toPeerId(true),
                    link: invite.link,
                    revoked: true
                }));
                const revokedInvite = asChatInvite(result.invite);
                const replacement = asChatInvite(result.replacement);
                if (revokedInvite) {
                    active = active.filter((candidate) => candidate.link !== invite.link);
                    revoked = [revokedInvite, ...revoked.filter((candidate) => candidate.link !== invite.link)];
                    if ((primaryInvite === null || primaryInvite === void 0 ? void 0 : primaryInvite.link) === invite.link)
                        primaryInvite = replacement;
                    await ((_a = options.onUpdate) === null || _a === void 0 ? void 0 : _a.call(options, revokedInvite));
                    emit();
                }
                return revokedInvite;
            },
        async deleteInvite(invite) {
                const result = await runSave(() => backend.invites.delete(options.payload.chatId.toPeerId(true), invite.link));
                if (result === undefined && disposed)
                    return false;
                revoked = revoked.filter((candidate) => candidate.link !== invite.link);
                active = active.filter((candidate) => candidate.link !== invite.link);
                emit();
                return true;
            },
        async deleteAllRevoked() {
                const result = await runSave(() => backend.invites.deleteAllRevoked(options.payload.chatId.toPeerId(true), options.payload.adminId));
                if (result === undefined && disposed)
                    return false;
                revoked = [];
                emit();
                return true;
            },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
export function createChatInviteLinkController(options) {
    const listeners = new Set();
    let disposed = false;
    let rows = [];
    let isLoading = false;
    let isEnd = false;
    let query = '';
    let hasLoaded = false;
    let actionPeerId;
    let generation = 0;
    const getSnapshot = () => ({rows: [...rows], isLoading, isEnd, query, actionPeerId});
    const emit = () => {
        if(disposed)
            return;
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const load = async(nextQuery = query) => {
        if(disposed)
            return false;
        const isNewQuery = nextQuery !== query;
        if(isNewQuery) {
            query = nextQuery;
            generation++;
        } else if(isLoading || isEnd) {
            emit();
            return false;
        }
        const currentGeneration = generation;
        const isFreshFetch = isNewQuery || !hasLoaded;
        isLoading = true;
        emit();
        try {
            const lastRow = isFreshFetch ? undefined : rows[rows.length - 1];
            const result = await backend.invites.getImporters({
                peerId: options.payload.chatId.toPeerId(true),
                link: options.payload.chatInvite.link,
                requested: !!options.payload.chatInvite.requested,
                query,
                limit: 50,
                offsetDate: lastRow?.date,
                offsetPeerId: lastRow?.peerId
            });
            if(disposed || currentGeneration !== generation)
                return false;
            const nextRows = createImporterRows(result.items, result.users, !!options.payload.chatInvite.requested);
            rows = isFreshFetch ? nextRows : rows.concat(nextRows);
            hasLoaded = true;
            isEnd = result.items.length < 50;
            return true;
        } catch(error) {
            if(currentGeneration === generation) {
                options.onError?.(error);
            }
            return false;
        } finally {
            if(currentGeneration === generation) {
                isLoading = false;
                emit();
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
        loadMore: () => load(query),
        async toggleRequest(peerId, approved) {
                var _a, _b, _c;
                if (disposed || actionPeerId !== undefined || !rows.some((row) => peerKey(row.peerId) === peerKey(peerId)))
                    return false;
                actionPeerId = peerId;
                emit();
                try {
                    await backend.invites.reviewJoinRequest({peerId: options.payload.chatId.toPeerId(true), userPeerId: peerId, approved});
                    rows = rows.filter((row) => peerKey(row.peerId) !== peerKey(peerId));
                    await ((_b = (_a = options.payload).onUpdate) === null || _b === void 0 ? void 0 : _b.call(_a, Object.assign(Object.assign({}, options.payload.chatInvite), { requested: Math.max(0, (options.payload.chatInvite.requested || 0) - 1) })));
                    return true;
                }
                catch (error) {
                    (_c = options.onError) === null || _c === void 0 ? void 0 : _c.call(options, error);
                    return false;
                }
                finally {
                    actionPeerId = undefined;
                    emit();
                }
            },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
export function getInviteLinkDisplay(invite, now = Math.floor(Date.now() / 1000)) {
    const details = backend.model.chatInvite.linkDetails(invite);
    const active = isActiveInvite(invite, now);
    const expired = !!details?.expiresAt && details.expiresAt <= now;
    const usage = details?.usage || 0;
    const usageLabel = details?.usageLimit ? `${usage}/${details.usageLimit}` : `${usage}`;
    const statusLabel = backend.model.chatInvite.isRevoked(invite) ? 'revoked' : expired ? 'expired' : active ? 'active' : 'limit-reached';
    return { active, expired, usageLabel, statusLabel };
}
