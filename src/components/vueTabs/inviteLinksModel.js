var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import { inviteTitle, isActiveInvite } from '@components/vueTabs/inviteLinkSharedModel';
function peerKey(peerId) {
    return String(peerId);
}
function asChatInvite(value) {
    return (value === null || value === void 0 ? void 0 : value._) === 'chatInviteExported' ? value : undefined;
}
function toRow(invite, revoked) {
    const joined = invite.usage || 0;
    const requested = invite.requested || 0;
    const now = Math.floor(Date.now() / 1000);
    const expired = !!invite.expire_date && invite.expire_date <= now;
    const remaining = invite.usage_limit ? Math.max(0, invite.usage_limit - joined) : undefined;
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
    if (getPeerActiveUsernames(chat).length || chatFull._ === 'communityFull')
        return undefined;
    return asChatInvite(chatFull.exported_invite);
}
function getUserTitle(user, peerId) {
    if (!user || user._ === 'userEmpty')
        return String(peerId);
    return [user.first_name, user.last_name].filter(Boolean).join(' ') || String(peerId);
}
function createImporterRows(importers, users, requested) {
    return importers.map((importer) => {
        const peerId = importer.user_id.toPeerId(false);
        const user = users.find((candidate) => String(candidate.id) === String(importer.user_id));
        return {
            peerId,
            title: getUserTitle(user, peerId),
            username: user && user._ !== 'userEmpty' ? user.username : undefined,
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
    const runSave = (action) => __awaiter(this, void 0, void 0, function* () {
        if (disposed || isSaving)
            return undefined;
        isSaving = true;
        emit();
        try {
            return yield action();
        }
        finally {
            isSaving = false;
            emit();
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
                error = undefined;
                emit();
                try {
                    const p = options.payload.p;
                    const [loadedChat, chatFull, inviteResponse, revokedResponse, adminResponse] = yield Promise.all([
                        options.managers.appChatsManager.getChat(options.payload.chatId),
                        (p === null || p === void 0 ? void 0 : p.chatFull) || options.managers.appProfileManager.getChatFull(options.payload.chatId),
                        (p === null || p === void 0 ? void 0 : p.invites) || options.managers.appChatInvitesManager.getExportedChatInvites({ chatId: options.payload.chatId, adminId: options.payload.adminId }),
                        (p === null || p === void 0 ? void 0 : p.invitesRevoked) || options.managers.appChatInvitesManager.getExportedChatInvites({ chatId: options.payload.chatId, adminId: options.payload.adminId, revoked: true }),
                        options.payload.adminId || !((_a = options.payload.p) === null || _a === void 0 ? void 0 : _a.adminsInvites) ?
                            (options.payload.adminId ? undefined : options.managers.appChatInvitesManager.getAdminsWithInvites(options.payload.chatId)) :
                            options.payload.p.adminsInvites
                    ]);
                    if (disposed)
                        return false;
                    chat = loadedChat;
                    const allActive = responseInvites(inviteResponse);
                    const allRevoked = responseInvites(revokedResponse);
                    primaryInvite = getPrimaryInvite(chat, chatFull, options.payload.adminId, allActive);
                    active = allActive.filter((invite) => invite.link !== (primaryInvite === null || primaryInvite === void 0 ? void 0 : primaryInvite.link));
                    revoked = allRevoked;
                    const loadedAdmins = adminResponse;
                    admins = ((loadedAdmins === null || loadedAdmins === void 0 ? void 0 : loadedAdmins.admins) || []).map((admin) => ({
                        id: admin.admin_id,
                        invitesCount: admin.invites_count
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
            });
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
        createInvite(draft) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                const result = yield runSave(() => options.managers.appChatInvitesManager.exportChatInvite({
                    chatId: options.payload.chatId,
                    title: draft.title,
                    expireDate: draft.expireDate,
                    usageLimit: draft.usageLimit,
                    requestNeeded: draft.requestNeeded,
                    stars: draft.stars
                }));
                const invite = asChatInvite(result);
                if (invite) {
                    active = [invite, ...active];
                    yield ((_a = options.onUpdate) === null || _a === void 0 ? void 0 : _a.call(options, invite));
                    emit();
                }
                return invite;
            });
        },
        editInvite(previous, draft) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                const result = yield runSave(() => options.managers.appChatInvitesManager.editExportedChatInvite({
                    chatId: options.payload.chatId,
                    link: previous.link,
                    expireDate: draft.expireDate,
                    usageLimit: draft.usageLimit,
                    requestNeeded: draft.requestNeeded,
                    title: draft.title
                }));
                const invite = asChatInvite(result.invite);
                if (invite) {
                    replaceInvite(previous, invite);
                    yield ((_a = options.onUpdate) === null || _a === void 0 ? void 0 : _a.call(options, invite));
                    emit();
                }
                return invite;
            });
        },
        revokeInvite(invite) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a;
                const result = yield runSave(() => options.managers.appChatInvitesManager.editExportedChatInvite({
                    chatId: options.payload.chatId,
                    link: invite.link,
                    revoked: true
                }));
                const revokedInvite = asChatInvite(result.invite);
                const replacement = asChatInvite(result.new_invite);
                if (revokedInvite) {
                    active = active.filter((candidate) => candidate.link !== invite.link);
                    revoked = [revokedInvite, ...revoked.filter((candidate) => candidate.link !== invite.link)];
                    if ((primaryInvite === null || primaryInvite === void 0 ? void 0 : primaryInvite.link) === invite.link)
                        primaryInvite = replacement;
                    yield ((_a = options.onUpdate) === null || _a === void 0 ? void 0 : _a.call(options, revokedInvite));
                    emit();
                }
                return revokedInvite;
            });
        },
        deleteInvite(invite) {
            return __awaiter(this, void 0, void 0, function* () {
                const result = yield runSave(() => options.managers.appChatInvitesManager.deleteExportedChatInvite(options.payload.chatId, invite.link));
                if (result === undefined && disposed)
                    return false;
                revoked = revoked.filter((candidate) => candidate.link !== invite.link);
                active = active.filter((candidate) => candidate.link !== invite.link);
                emit();
                return true;
            });
        },
        deleteAllRevoked() {
            return __awaiter(this, void 0, void 0, function* () {
                const result = yield runSave(() => options.managers.appChatInvitesManager.deleteRevokedExportedChatInvites(options.payload.chatId, options.payload.adminId));
                if (result === undefined && disposed)
                    return false;
                revoked = [];
                emit();
                return true;
            });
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
    let actionPeerId;
    let generation = 0;
    const getSnapshot = () => ({ rows: [...rows], isLoading, isEnd, query, actionPeerId });
    const emit = () => {
        if (disposed)
            return;
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const load = (...args_1) => __awaiter(this, [...args_1], void 0, function* (nextQuery = query) {
        var _a;
        if (disposed)
            return false;
        if (nextQuery !== query) {
            query = nextQuery;
            rows = [];
            isEnd = false;
            generation++;
        }
        if (isLoading || isEnd) {
            emit();
            return false;
        }
        const currentGeneration = generation;
        isLoading = true;
        emit();
        try {
            const lastRow = rows[rows.length - 1];
            const result = yield options.managers.appChatInvitesManager.getChatInviteImporters({
                chatId: options.payload.chatId,
                link: options.payload.chatInvite.link,
                requested: !!options.payload.chatInvite.requested,
                q: query,
                limit: 50,
                offsetDate: lastRow === null || lastRow === void 0 ? void 0 : lastRow.date,
                offsetUserId: lastRow === null || lastRow === void 0 ? void 0 : lastRow.peerId
            });
            if (disposed || currentGeneration !== generation)
                return false;
            rows = rows.concat(createImporterRows(result.importers, result.users, !!options.payload.chatInvite.requested));
            isEnd = result.importers.length < 50;
            return true;
        }
        catch (error) {
            (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error);
            return false;
        }
        finally {
            isLoading = false;
            emit();
        }
    });
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        load,
        loadMore: () => load(query),
        toggleRequest(peerId, approved) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a, _b, _c;
                if (disposed || actionPeerId !== undefined || !rows.some((row) => peerKey(row.peerId) === peerKey(peerId)))
                    return false;
                actionPeerId = peerId;
                emit();
                try {
                    yield options.managers.appChatsManager.hideChatJoinRequest(options.payload.chatId, peerId, approved);
                    rows = rows.filter((row) => peerKey(row.peerId) !== peerKey(peerId));
                    yield ((_b = (_a = options.payload).onUpdate) === null || _b === void 0 ? void 0 : _b.call(_a, Object.assign(Object.assign({}, options.payload.chatInvite), { requested: Math.max(0, (options.payload.chatInvite.requested || 0) - 1) })));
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
            });
        },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
export function getInviteLinkDisplay(invite, now = Math.floor(Date.now() / 1000)) {
    const active = isActiveInvite(invite, now);
    const expired = !!invite.expire_date && invite.expire_date <= now;
    const usage = invite.usage || 0;
    const usageLabel = invite.usage_limit ? `${usage}/${invite.usage_limit}` : `${usage}`;
    const statusLabel = invite.pFlags.revoked ? 'revoked' : expired ? 'expired' : active ? 'active' : 'limit-reached';
    return { active, expired, usageLabel, statusLabel };
}
