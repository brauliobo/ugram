import { getCommunityAddMode } from '@appManagers/utils/communities/communityAddMode';
import hasRights from '@appManagers/utils/chats/hasRights';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import { canSaveCommunityEdit, hasCommunityEditChanges, saveCurrentCommunityAvatar } from '@components/communities/communityEditState';
export function getCommunityPeerKind(peer) {
    if ((peer === null || peer === void 0 ? void 0 : peer._) === 'user' && peer.pFlags.bot) {
        return 'bot';
    }
    if ((peer === null || peer === void 0 ? void 0 : peer._) === 'channel' && peer.pFlags.broadcast) {
        return 'channel';
    }
    return 'group';
}
export function getCommunityPeerPresentation(peer) {
    const kind = getCommunityPeerKind(peer);
    if (kind === 'bot') {
        return {
            kind,
            titleKey: 'Community.AddBot',
            descriptionKey: 'Community.BotDescription',
            suggestionKey: 'Community.AddBotConfirm',
            addedKey: 'Community.BotAdded'
        };
    }
    if (kind === 'channel') {
        return {
            kind,
            titleKey: 'Community.AddChannel',
            descriptionKey: 'Community.ChannelDescription',
            suggestionKey: 'Community.AddChannelConfirm',
            addedKey: 'Community.ChannelAdded'
        };
    }
    return {
        kind,
        titleKey: 'Community.AddGroup',
        descriptionKey: 'Community.Description',
        suggestionKey: 'Community.AddGroupConfirm',
        addedKey: 'Community.GroupAdded'
    };
}
export async function saveCommunityChatSettings(options) {
        var _a;
        try {
            if (options.onSave) {
                await options.onSave(options.visibility);
            }
            else if (options.communityId) {
                if (!(await options.canManageLinkedPeers(options.communityId)) &&
                    !(await options.confirmSuggestion(options.suggestionKey)))
                    return false;
                const result = await options.togglePeerLink({
                    communityId: options.communityId,
                    peerId: options.peerId,
                    action: options.visibility
                });
                options.notify(result.status === 'requested' ? 'Community.RequestSent' : options.addedKey);
            }
            const target = options.returnToEditChat ? 'editChat' :
                (options.returnToEditCommunity ? 'editCommunity' : undefined);
            if (target && (await ((_a = options.closeTo) === null || _a === void 0 ? void 0 : _a.call(options, target))))
                return true;
            options.close();
            return true;
        }
        catch (error) {
            if (error.type === 'COMMUNITY_PEERS_TOO_MUCH') {
                try {
                    const limit = await options.getPeersLimit(options.peerId.isUser());
                    options.showPeersLimit(limit, options.peerId.isUser());
                    return false;
                }
                catch (limitError) {
                    console.error('load community peers limit error', limitError);
                }
            }
            options.notify('Error.AnError');
            throw error;
        }
    }
export function createAddGroupController(options) {
    let snapshot = {
        communities: [],
        isLoading: false,
        isReady: false
    };
    let disposed = false;
    const listeners = new Set();
    const emit = () => {
        if (!disposed)
            listeners.forEach((listener) => listener(snapshot));
    };
    return {
        async load() {
                if (disposed || snapshot.isLoading)
                    return;
                snapshot = Object.assign(Object.assign({}, snapshot), { isLoading: true, error: undefined });
                emit();
                try {
                    const communities = await options.managers.getJoinedCommunities();
                    if (disposed)
                        return;
                    snapshot = {
                        communities,
                        isLoading: false,
                        isReady: true
                    };
                    emit();
                    void Promise.all(communities.map((community) => {
                        return Promise.resolve(options.profileManager.getChatFull(community.id.toChatId()))
                            .catch(() => undefined);
                    }));
                }
                catch (error) {
                    if (disposed)
                        return;
                    snapshot = Object.assign(Object.assign({}, snapshot), { isLoading: false, isReady: true, error });
                    emit();
                }
            },
        subscribe(listener) {
            listeners.add(listener);
            listener(snapshot);
            return () => listeners.delete(listener);
        },
        getSnapshot: () => snapshot,
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
export function getCommunityEditPermissions(community) {
    const hasPermission = (permission) => {
        return hasRights(community, permission);
    };
    return {
        canEditInfo: hasPermission('change_info'),
        canManageChats: hasPermission('manage_linked_peers'),
        canDeleteCommunity: community._ === 'community' && !!community.pFlags.creator
    };
}
export function getCommunityEditInitialState(community, full) {
    const savedMode = getCommunityAddMode(community._ === 'community' ? community.default_banned_rights : undefined);
    return {
        savedTitle: community.title,
        title: community.title,
        savedAbout: (full === null || full === void 0 ? void 0 : full.about) || '',
        about: (full === null || full === void 0 ? void 0 : full.about) || '',
        savedMode,
        mode: savedMode
    };
}
export function getCommunityEditChanges(options) {
    const state = {
        title: options.title,
        savedTitle: options.savedTitle,
        about: options.about,
        savedAbout: options.savedAbout,
        mode: options.mode,
        savedMode: options.savedMode,
        hasAvatarPreview: options.hasAvatarPreview
    };
    const permissions = {
        canEditInfo: options.permissions.canEditInfo,
        canManageChats: options.permissions.canManageChats
    };
    return {
        dirty: hasCommunityEditChanges(Object.assign(Object.assign({}, state), permissions)),
        canSave: canSaveCommunityEdit(Object.assign(Object.assign(Object.assign({}, state), permissions), { saving: !!options.saving }))
    };
}
export function createCommunityEditController(options) {
    let disposed = false;
    return {
        async load() {
                let community = await options.managers.appChatsManager.getChat(options.communityId);
                if ((community === null || community === void 0 ? void 0 : community._) !== 'community' && (community === null || community === void 0 ? void 0 : community._) !== 'communityForbidden') {
                    await options.managers.appCommunitiesManager.reloadCommunity(options.communityId, false);
                    community = (await options.managers.appChatsManager.getChat(options.communityId));
                }
                const full = await options.managers.appProfileManager.getChatFull(options.communityId);
                if ((community === null || community === void 0 ? void 0 : community._) !== 'community' && (community === null || community === void 0 ? void 0 : community._) !== 'communityForbidden' || (full === null || full === void 0 ? void 0 : full._) !== 'communityFull') {
                    throw new Error('Community data is unavailable');
                }
                return { community, full };
            },
        async save(saveOptions) {
                var _a;
                if (disposed)
                    return {
                        savedTitle: saveOptions.savedTitle,
                        savedAbout: saveOptions.savedAbout,
                        savedMode: saveOptions.savedMode,
                        avatarSaved: false
                    };
                const { permissions } = saveOptions;
                const changes = getCommunityEditChanges(saveOptions);
                if (!changes.canSave) {
                    return {
                        savedTitle: saveOptions.savedTitle,
                        savedAbout: saveOptions.savedAbout,
                        savedMode: saveOptions.savedMode,
                        avatarSaved: false
                    };
                }
                let savedTitle = saveOptions.savedTitle;
                let savedAbout = saveOptions.savedAbout;
                let savedMode = saveOptions.savedMode;
                let avatarSaved = false;
                try {
                    if (permissions.canEditInfo && saveOptions.title.trim() !== savedTitle) {
                        await options.managers.appChatsManager.editTitle(options.communityId, saveOptions.title.trim());
                        savedTitle = saveOptions.title.trim();
                    }
                    if (permissions.canEditInfo && saveOptions.about !== savedAbout) {
                        await options.managers.appChatsManager.editAbout(options.communityId, saveOptions.about);
                        savedAbout = saveOptions.about;
                    }
                    if (permissions.canManageChats && saveOptions.mode !== savedMode) {
                        await options.managers.appCommunitiesManager.editDefaultBannedRightsMode(options.communityId, saveOptions.mode);
                        savedMode = saveOptions.mode;
                    }
                    if (permissions.canEditInfo && saveOptions.hasAvatarPreview && saveOptions.uploadAvatar) {
                        await saveCurrentCommunityAvatar({
                            getPayload: () => saveOptions.uploadAvatar,
                            save: (upload) => options.managers.appChatsManager.editPhoto(options.communityId, upload),
                            clear: () => {
                                avatarSaved = true;
                                saveOptions.uploadAvatar = undefined;
                            }
                        });
                    }
                    return { savedTitle, savedAbout, savedMode, avatarSaved };
                }
                catch (error) {
                    (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error);
                    options.notify('Error.AnError');
                    throw error;
                }
            },
        async delete(communityId) {
                var _a;
                if (disposed)
                    return;
                try {
                    await options.managers.appChatsManager.delete(communityId);
                    options.notify('Community.Deleted');
                    options.close();
                }
                catch (error) {
                    (_a = options.onError) === null || _a === void 0 ? void 0 : _a.call(options, error);
                    options.notify('Error.AnError');
                    throw error;
                }
            },
        dispose() {
            disposed = true;
        }
    };
}
export function filterCommunityCandidates(chats, bots, query) {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const matches = (parts) => {
        return !normalizedQuery || parts
            .filter((part) => !!part)
            .some((part) => part.toLocaleLowerCase().includes(normalizedQuery));
    };
    const chatPeerIds = chats
        .filter((chat) => chat._ === 'channel' && matches([chat.title]))
        .map((chat) => chat.id.toPeerId(true));
    const botPeerIds = bots
        .filter((bot) => bot._ === 'user' && matches([
        bot.first_name,
        bot.last_name,
        bot.username
    ]))
        .map((bot) => bot.id.toPeerId(false));
    return [...chatPeerIds, ...botPeerIds];
}
export function createCommunityCandidatesController(options) {
    let chats = [];
    let bots = [];
    let disposed = false;
    let promise;
    let query = '';
    let snapshot = {
        peerIds: [],
        isLoading: false,
        isReady: false
    };
    const listeners = new Set();
    const emit = () => {
        snapshot = Object.assign(Object.assign({}, snapshot), {
            peerIds: filterCommunityCandidates(chats, bots, query)
        });
        if(!disposed)
            listeners.forEach((listener) => listener(snapshot));
    };
    return {
        load() {
            if (promise)
                return promise;
            snapshot = Object.assign(Object.assign({}, snapshot), {isLoading: true});
            emit();
            promise = Promise.all([
                options.managers.getChatsToAdd(),
                options.managers.getBotsToAdd()
            ]).then(([nextChats, nextBots]) => {
                if (disposed)
                    return;
                chats = nextChats;
                bots = nextBots;
                snapshot = Object.assign(Object.assign({}, snapshot), {
                    isLoading: false,
                    isReady: true,
                    error: undefined
                });
                emit();
            }).catch((error) => {
                if(disposed)
                    return;
                snapshot = Object.assign(Object.assign({}, snapshot), {
                    isLoading: false,
                    isReady: true,
                    error
                });
                emit();
                throw error;
            });
            return promise;
        },
        search(nextQuery) {
            query = nextQuery;
            emit();
        },
        subscribe(listener) {
            listeners.add(listener);
            listener(snapshot);
            return () => listeners.delete(listener);
        },
        getSnapshot: () => snapshot,
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
export function getVisibleCommunityRequests(state, stagedPeerIds) {
    return ((state === null || state === void 0 ? void 0 : state.requests) || []).filter((request) => !stagedPeerIds.has(getPeerId(request.peer)));
}
export function createCommunityPendingRequestsController(options) {
    var _a;
    let disposed = false;
    let activeAction;
    const commits = new Set();
    const stagedPeerIds = new Set();
    const listeners = new Set();
    let community = options.initialCommunity;
    let state = options.initialState;
    let snapshot = {
        community,
        state,
        visibleRequests: getVisibleCommunityRequests(state, stagedPeerIds),
        loading: !state,
        loadingMore: false,
        loadFailed: false,
        bulkWorking: false,
        retrying: false,
        onlyAdminsCanAdd: !!community && community._ === 'community' && !!((_a = community.default_banned_rights) === null || _a === void 0 ? void 0 : _a.pFlags.manage_linked_peers)
    };
    const emit = () => {
        var _a;
        snapshot = Object.assign(Object.assign({}, snapshot), { community,
            state, visibleRequests: getVisibleCommunityRequests(state, stagedPeerIds), onlyAdminsCanAdd: !!community && community._ === 'community' && !!((_a = community.default_banned_rights) === null || _a === void 0 ? void 0 : _a.pFlags.manage_linked_peers) });
        if (!disposed)
            listeners.forEach((listener) => listener(snapshot));
    };
    const commit = (action) => {
        if (action.canceled || action.committed)
            return Promise.resolve();
        action.committed = true;
        if (activeAction === action)
            activeAction = undefined;
        const promise = options.managers.togglePeerLinkRequestApproval({
            communityId: options.communityId,
            peerId: action.peerId,
            reject: action.reject
        })
            .catch((error) => options.showError(error, action.request))
            .then(() => { })
            .finally(() => {
            commits.delete(promise);
            stagedPeerIds.delete(action.peerId);
            emit();
        });
        commits.add(promise);
        return promise;
    };
    const load = async() => {
        if (disposed)
            return;
        snapshot = Object.assign(Object.assign({}, snapshot), { loading: true, retrying: true, loadFailed: false });
        emit();
        try {
            const [nextCommunity, result] = await Promise.all([
                community ? Promise.resolve(community) : options.managers.appChatsManager.getChat(options.communityId),
                options.managers.getPeerLinkRequests({ communityId: options.communityId })
            ]);
            if (disposed)
                return;
            community = nextCommunity;
            state = {
                loaded: true,
                totalCount: result.total_count,
                requests: result.requests,
                nextOffset: result.next_offset
            };
            snapshot = Object.assign(Object.assign({}, snapshot), { loading: false, retrying: false, loadFailed: false });
            emit();
        }
        catch (error) {
            if (disposed)
                return;
            snapshot = Object.assign(Object.assign({}, snapshot), { loading: false, retrying: false, loadFailed: true });
            emit();
            options.notify('Community.RequestsLoadFailed');
            throw error;
        }
    };
    return {
        start: async() => {
            if (state) {
                emit();
                return;
            }
            await load();
        },
        retry: load,
        async loadMore() {
                if (disposed || !(state === null || state === void 0 ? void 0 : state.nextOffset) || snapshot.loadingMore)
                    return;
                snapshot = Object.assign(Object.assign({}, snapshot), { loadingMore: true });
                emit();
                try {
                    const result = await options.managers.getPeerLinkRequests({
                        communityId: options.communityId,
                        offset: state.nextOffset
                    });
                    if (disposed)
                        return;
                    const known = new Set(state.requests.map((request) => getPeerId(request.peer)));
                    state = Object.assign(Object.assign({}, state), { requests: state.requests.concat(result.requests.filter((request) => {
                            const peerId = getPeerId(request.peer);
                            if (known.has(peerId))
                                return false;
                            known.add(peerId);
                            return true;
                        })), totalCount: result.total_count, nextOffset: result.next_offset });
                }
                catch (error) {
                    if (!disposed) {
                        options.notify('Community.RequestsLoadFailed');
                        await options.showError(error);
                    }
                }
                finally {
                    snapshot = Object.assign(Object.assign({}, snapshot), { loadingMore: false });
                    emit();
                }
            },
        stage(request, reject) {
            const peerId = getPeerId(request.peer);
            if (disposed || stagedPeerIds.has(peerId))
                return;
            if (activeAction)
                void commit(activeAction);
            const action = {
                peerId,
                request,
                reject,
                canceled: false,
                committed: false
            };
            activeAction = action;
            stagedPeerIds.add(peerId);
            emit();
            options.showUndo({
                reject,
                onCommit: () => void commit(action),
                onUndo: () => {
                    if (action.committed)
                        return;
                    action.canceled = true;
                    if (activeAction === action)
                        activeAction = undefined;
                    stagedPeerIds.delete(peerId);
                    emit();
                }
            });
        },
        async applyAll(reject) {
                if (disposed || snapshot.bulkWorking)
                    return;
                const count = (state === null || state === void 0 ? void 0 : state.totalCount) || snapshot.visibleRequests.length;
                if (!(await options.confirmAll(reject, count)))
                    return;
                snapshot = Object.assign(Object.assign({}, snapshot), { bulkWorking: true });
                emit();
                try {
                    if (activeAction)
                        void commit(activeAction);
                    await Promise.all([...commits]);
                    await options.managers.toggleAllPeerLinkRequestApproval(options.communityId, reject);
                    options.close();
                    options.notify(reject ? 'Community.RequestsDeclined' : 'Community.RequestsAdded');
                }
                catch (error) {
                    await options.showError(error);
                }
                finally {
                    snapshot = Object.assign(Object.assign({}, snapshot), { bulkWorking: false });
                    emit();
                }
            },
        subscribe(listener) {
            listeners.add(listener);
            listener(snapshot);
            return () => listeners.delete(listener);
        },
        getSnapshot: () => snapshot,
        dispose() {
            if (disposed)
                return;
            if (activeAction)
                void commit(activeAction);
            disposed = true;
            listeners.clear();
        }
    };
}
