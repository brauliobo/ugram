import {inviteTitle, isActiveInvite} from '@components/vueTabs/inviteLinkSharedModel';
import backend from '@backend';
import {PeerFullKind} from '@backend/model';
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
                if (disposed)
                    return false;
                isLoading = true;
                error = undefined;
                emit();
                try {
                    const p = fresh ? undefined : options.payload.p;
                    const [loadedChat, chatFull, inviteResponse, revokedResponse, adminResponse] = await Promise.all([
                        backend.peers.get(options.payload.chatId.toPeerId(true)),
                        (p === null || p === void 0 ? void 0 : p.chatFull) || backend.profile.getFull({ peerId: options.payload.chatId.toPeerId(true) }),
                        (p === null || p === void 0 ? void 0 : p.invites) || backend.invites.list({ peerId: options.payload.chatId.toPeerId(true), adminPeerId: options.payload.adminId }),
                        (p === null || p === void 0 ? void 0 : p.invitesRevoked) || backend.invites.list({ peerId: options.payload.chatId.toPeerId(true), adminPeerId: options.payload.adminId, revoked: true }),
                        options.payload.adminId || !p?.adminsInvites ?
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
                    const adminPeers = await Promise.all(loadedAdmins.map((admin) => backend.peers.get(admin.peerId)));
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
export function getInviteLinkDisplay(invite, now = Math.floor(Date.now() / 1000)) {
    const details = backend.model.chatInvite.linkDetails(invite);
    const active = isActiveInvite(invite, now);
    const expired = !!details?.expiresAt && details.expiresAt <= now;
    const usage = details?.usage || 0;
    const usageLabel = details?.usageLimit ? `${usage}/${details.usageLimit}` : `${usage}`;
    const statusLabel = backend.model.chatInvite.isRevoked(invite) ? 'revoked' : expired ? 'expired' : active ? 'active' : 'limit-reached';
    return { active, expired, usageLabel, statusLabel };
}
