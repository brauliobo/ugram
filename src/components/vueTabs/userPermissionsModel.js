import deepEqual from '@helpers/object/deepEqual';
import backend from '@backend';
import {ChatRight, ParticipantRole} from '@backend/model';
import {BANNED_RIGHTS_UNTIL_FOREVER} from '@backend/constants';
const isChannel = (chat) => backend.model.peer.isChannel(chat) && !backend.model.peer.isForbidden(chat);
const isChat = (chat) => backend.model.peer.isChat(chat) && !backend.model.peer.isForbidden(chat);
function getFlagValue(rights, flag) {
    return backend.model.peer.hasRightsFlag(rights, flag);
}
function getPermissionField(definition, options) {
    var _a;
    const mainFlag = definition.flags[0];
    const checked = (_a = definition.checked) !== null && _a !== void 0 ? _a : (definition.isParent ? false : options.canGrant ?
        getFlagValue(options.rights, mainFlag) :
        backend.model.peer.hasRights(options.chat, mainFlag, options.rights));
    let restrictionText = definition.restrictionText;
    if (!restrictionText) {
        if (!options.canEdit) {
            restrictionText = 'EditAdminCantEdit';
        }
        else if (options.applyPermissionRules !== false && !definition.isParent && (options.canGrant ?
            !options.canGrant(mainFlag) :
            ((backend.model.participant.isCreator(options.participant) && mainFlag !== ChatRight.ANONYMOUS) ||
                !backend.model.peer.hasRights(options.chat, mainFlag, options.rights)))) {
            restrictionText = 'EditCantEditPermissions';
        }
    }
    return {
        key: definition.key,
        flags: definition.flags,
        text: definition.text,
        checked,
        disabled: !!restrictionText,
        restrictionText,
        parentKey: definition.parentKey,
        isParent: definition.isParent
    };
}
function getAdminPermissionDefinitions(chat) {
    const broadcast = isChannel(chat) && backend.model.peer.isBroadcast(chat);
    const forum = isChannel(chat) && backend.model.peer.isForum(chat);
    const definitions = [{
            key: ChatRight.CHANGE_INFO,
            flags: [ChatRight.CHANGE_INFO],
            text: broadcast ? 'EditAdminChangeChannelInfo' : 'EditAdminChangeGroupInfo'
        }];
    if (broadcast) {
        definitions.push({
            key: 'manageMessagesGroup',
            flags: [],
            text: 'AdminRights.ManageMessages',
            isParent: true
        }, {
            key: ChatRight.POST_MESSAGES,
            flags: [ChatRight.POST_MESSAGES],
            text: 'EditAdminPostMessages',
            parentKey: 'manageMessagesGroup'
        }, {
            key: ChatRight.EDIT_MESSAGES,
            flags: [ChatRight.EDIT_MESSAGES],
            text: 'EditAdminEditMessages',
            parentKey: 'manageMessagesGroup'
        }, {
            key: ChatRight.DELETE_MESSAGES,
            flags: [ChatRight.DELETE_MESSAGES],
            text: 'EditAdminDeleteMessages',
            parentKey: 'manageMessagesGroup'
        }, {
            key: 'manageStoriesGroup',
            flags: [],
            text: 'AdminRights.ManageStories',
            isParent: true
        }, {
            key: ChatRight.POST_STORIES,
            flags: [ChatRight.POST_STORIES],
            text: 'AdminRights.PostStories',
            parentKey: 'manageStoriesGroup'
        }, {
            key: ChatRight.EDIT_STORIES,
            flags: [ChatRight.EDIT_STORIES],
            text: 'AdminRights.EditStories',
            parentKey: 'manageStoriesGroup'
        }, {
            key: ChatRight.DELETE_STORIES,
            flags: [ChatRight.DELETE_STORIES],
            text: 'AdminRights.DeleteStories',
            parentKey: 'manageStoriesGroup'
        });
    }
    else {
        definitions.push({
            key: ChatRight.DELETE_MESSAGES,
            flags: [ChatRight.DELETE_MESSAGES],
            text: 'EditAdminGroupDeleteMessages'
        }, {
            key: ChatRight.BAN_USERS,
            flags: [ChatRight.BAN_USERS],
            text: 'EditAdminBanUsers'
        }, {
            key: ChatRight.INVITE_USERS,
            flags: [ChatRight.INVITE_USERS],
            text: 'EditAdminAddUsersViaLink'
        }, {
            key: ChatRight.PIN_MESSAGES,
            flags: [ChatRight.PIN_MESSAGES],
            text: 'EditAdminPinMessages'
        });
    }
    if (forum) {
        definitions.push({
            key: ChatRight.MANAGE_TOPICS,
            flags: [ChatRight.MANAGE_TOPICS],
            text: 'ManageTopicsPermission'
        });
    }
    definitions.push({
        key: ChatRight.MANAGE_CALL,
        flags: [ChatRight.MANAGE_CALL],
        text: broadcast ? 'StartVoipChatPermission' : 'Channel.EditAdmin.ManageCalls'
    });
    if (broadcast) {
        definitions.push({
            key: 'inviteSubscribers',
            flags: [ChatRight.INVITE_USERS],
            text: 'Channel.EditAdmin.PermissionInviteSubscribers'
        }, {
            key: ChatRight.MANAGE_DIRECT_MESSAGES,
            flags: [ChatRight.MANAGE_DIRECT_MESSAGES],
            text: 'Channel.EditAdmin.ManageDirectMessages'
        });
    }
    else {
        definitions.push({
            key: ChatRight.ANONYMOUS,
            flags: [ChatRight.ANONYMOUS],
            text: 'EditAdminSendAnonymously',
            checked: false
        });
    }
    definitions.push({
        key: ChatRight.ADD_ADMINS,
        flags: [ChatRight.ADD_ADMINS],
        text: 'EditAdminAddAdmins'
    });
    return definitions;
}
export function createAdminPermissionFields(options) {
    const definitions = options.fields || getAdminPermissionDefinitions(options.chat);
    const fields = definitions.map((definition) => getPermissionField(definition, options));
    if (!options.fields) {
        const anonymous = fields.find((field) => field.key === ChatRight.ANONYMOUS);
        if (anonymous && !options.rights) {
            anonymous.checked = false;
        }
        const addAdmins = fields.find((field) => field.key === ChatRight.ADD_ADMINS);
        if (addAdmins && !options.rights) {
            addAdmins.checked = backend.model.participant.isCreator(options.participant);
        }
    }
    fields.forEach((field) => {
        var _a;
        if (!field.isParent)
            return;
        const children = fields.filter((child) => child.parentKey === field.key);
        field.checked = children.length > 0 && children.every((child) => child.checked);
        field.disabled = children.every((child) => child.disabled);
        field.restrictionText = (_a = children.find((child) => child.restrictionText)) === null || _a === void 0 ? void 0 : _a.restrictionText;
    });
    return fields;
}
export function getChatRestrictionRights(chat, participant) {
    const participantRights = backend.model.participant.isBannedRecord(participant) ?
        backend.model.peer.combineBannedRights(chat, backend.model.participant.bannedRights(participant)) :
        undefined;
    return participantRights || backend.model.peer.defaultBannedRights(chat);
}
export function createRestrictionPermissionFields(options) {
    const mediaFields = [{
            key: ChatRight.SEND_PHOTOS,
            flags: [ChatRight.SEND_PHOTOS],
            text: 'UserRestrictionsSendPhotos',
            parentKey: ChatRight.SEND_MEDIA
        }, {
            key: ChatRight.SEND_VIDEOS,
            flags: [ChatRight.SEND_VIDEOS],
            text: 'UserRestrictionsSendVideos',
            parentKey: ChatRight.SEND_MEDIA
        }, {
            key: ChatRight.SEND_STICKERS,
            flags: [ChatRight.SEND_STICKERS, ChatRight.SEND_GIFS],
            text: 'UserRestrictionsSendStickers',
            parentKey: ChatRight.SEND_MEDIA
        }, {
            key: ChatRight.SEND_AUDIOS,
            flags: [ChatRight.SEND_AUDIOS],
            text: 'UserRestrictionsSendMusic',
            parentKey: ChatRight.SEND_MEDIA
        }, {
            key: ChatRight.SEND_DOCUMENTS,
            flags: [ChatRight.SEND_DOCUMENTS],
            text: 'UserRestrictionsSendFiles',
            parentKey: ChatRight.SEND_MEDIA
        }, {
            key: ChatRight.SEND_VOICES,
            flags: [ChatRight.SEND_VOICES],
            text: 'UserRestrictionsSendVoices',
            parentKey: ChatRight.SEND_MEDIA
        }, {
            key: ChatRight.SEND_ROUND_VIDEOS,
            flags: [ChatRight.SEND_ROUND_VIDEOS],
            text: 'UserRestrictionsSendRound',
            parentKey: ChatRight.SEND_MEDIA
        }, {
            key: ChatRight.EMBED_LINKS,
            flags: [ChatRight.EMBED_LINKS],
            text: 'UserRestrictionsEmbedLinks',
            parentKey: ChatRight.SEND_MEDIA
        }, {
            key: ChatRight.SEND_POLLS,
            flags: [ChatRight.SEND_POLLS],
            text: 'UserRestrictionsSendPolls',
            parentKey: ChatRight.SEND_MEDIA
        }];
    const definitions = [{
            key: ChatRight.SEND_TEXT,
            flags: [ChatRight.SEND_TEXT],
            text: 'UserRestrictionsSend'
        }, {
            key: ChatRight.SEND_MEDIA,
            flags: [],
            text: 'UserRestrictionsSendMedia',
            isParent: true
        }, ...mediaFields, {
            key: ChatRight.INVITE_USERS,
            flags: [ChatRight.INVITE_USERS],
            text: 'UserRestrictionsInviteUsers'
        }, {
            key: ChatRight.PIN_MESSAGES,
            flags: [ChatRight.PIN_MESSAGES],
            text: 'UserRestrictionsPinMessages'
        }];
    if (isChannel(options.chat) && backend.model.peer.isForum(options.chat)) {
        definitions.push({
            key: ChatRight.MANAGE_TOPICS,
            flags: [ChatRight.MANAGE_TOPICS],
            text: 'CreateTopicsPermission'
        });
    }
    definitions.push({
        key: ChatRight.CHANGE_INFO,
        flags: [ChatRight.CHANGE_INFO],
        text: 'UserRestrictionsChangeInfo'
    });
    const hasPublicUsername = isChannel(options.chat) && !!backend.model.peer.activeUsernames(options.chat)[0];
    const fields = definitions.map((definition) => {
        const field = getPermissionField(Object.assign(Object.assign({}, definition), { checked: definition.isParent ? false : backend.model.peer.hasRights(options.chat, definition.flags[0], options.rights) }), {
            chat: options.chat,
            participant: options.participant,
            rights: options.rights,
            canEdit: true,
            applyPermissionRules: false
        });
        const mainFlag = definition.flags[0];
        if (!options.forChat &&
            !definition.isParent &&
            backend.model.peer.hasDefaultBannedRight(options.chat, mainFlag)) {
            field.restrictionText = 'UserRestrictionsDisabled';
            field.disabled = true;
        }
        else if (hasPublicUsername &&
            (definition.flags.includes(ChatRight.PIN_MESSAGES) || definition.flags.includes(ChatRight.CHANGE_INFO))) {
            field.restrictionText = options.participant ?
                'UserRestrictionsDisabled' :
                'EditCantEditPermissionsPublic';
            field.disabled = true;
        }
        return field;
    });
    fields.forEach((field) => {
        if (!field.isParent)
            return;
        const children = fields.filter((child) => child.parentKey === field.key);
        field.checked = children.length > 0 && children.every((child) => child.checked);
        field.disabled = children.every((child) => child.disabled);
    });
    return fields;
}
export function takeOutAdminRights(fields, options) {
    const visibleFlags = [];
    const enabledFlags = [];
    fields.forEach((field) => {
        field.flags.forEach((flag) => {
            visibleFlags.push(flag);
        });
        if(field.isParent || !field.checked)
            return;
        field.flags.forEach((flag) => {
            enabledFlags.push(flag);
        });
    });
    return backend.model.peer.buildAdminRights({
        chat: options.chat,
        flags: enabledFlags,
        visibleFlags,
        originalRights: options.originalRights,
        preserveUnhandledRights: options.preserveUnhandledRights
    });
}
export function takeOutBannedRights(fields, untilDate, originalRights) {
    const bannedFlags = {};
    const ignoredFlags = new Set([ChatRight.SEND_MEDIA]);
    const visibleFlags = new Set();
    fields.forEach((field) => {
        field.flags.forEach((flag) => visibleFlags.add(flag));
        if(field.isParent || field.checked)
            return;
        field.flags.forEach((flag) => {
            if(ignoredFlags.has(flag))
                return;
            bannedFlags[flag] = true;
        });
    });
    if(backend.model.peer.hasRightsFlag(originalRights, ChatRight.MANAGE_LINKED_PEERS) && !visibleFlags.has(ChatRight.MANAGE_LINKED_PEERS)) {
        bannedFlags[ChatRight.MANAGE_LINKED_PEERS] = true;
    }
    return backend.model.input.chatBannedRights({
        untilDate,
        flags: bannedFlags
    });
}
const defaultSnapshot = (kind) => ({
    kind,
    isAdminMode: false,
    isLoading: true,
    isReady: false,
    fields: [],
    canEdit: false,
    canDismiss: false,
    canClearException: false,
    isAdmin: false,
    isCreator: false,
    rank: '',
    rankEnabled: false,
    rankLabel: 'ChatAdmin',
    memberRank: '',
    memberRankEnabled: false,
    memberRankLabel: 'ChatMemberRank',
    canTransferOwnership: false,
    duration: BANNED_RIGHTS_UNTIL_FOREVER,
    showAddAsAdmin: false,
    addAsAdmin: true,
    showGuardBot: false,
    guardBotEnabled: false,
    hasChanges: false,
    isSaving: false
});
function isChannelParticipant(value) {
    return backend.model.participant.isChannelParticipant(value);
}
export function createUserPermissionsController(options) {
    const listeners = new Set();
    const actions = options.actions || {};
    const myId = options.myId || backend.session.peekMyId();
    const kind = 'communityId' in options.payload ? 'community' : 'chat';
    const snapshot = defaultSnapshot(kind);
    let initialDraft;
    let newAdmin = false;
    let started = false;
    let disposed = false;
    let chat;
    let community;
    let originalRights;
    let originalBannedRights;
    let participant;
    let isGroup = false;
    const emit = () => {
        listeners.forEach((listener) => listener(Object.assign(Object.assign({}, snapshot), { fields: snapshot.fields.map((field) => (Object.assign({}, field))) })));
    };
    const currentDraft = () => ({
        rights: snapshot.isAdminMode ?
            takeOutAdminRights(snapshot.fields, {
                chat: chat,
                originalRights,
                preserveUnhandledRights: kind === 'community'
            }) :
            takeOutBannedRights(snapshot.fields, snapshot.duration, originalBannedRights),
        rank: snapshot.rank,
        memberRank: snapshot.memberRank,
        duration: snapshot.duration,
        addAsAdmin: snapshot.addAsAdmin,
        guardBotEnabled: snapshot.guardBotEnabled
    });
    const updateDirty = () => {
        snapshot.hasChanges = newAdmin || !!initialDraft && !deepEqual(currentDraft(), initialDraft);
    };
    const emitChange = () => {
        updateDirty();
        emit();
    };
    const isThisBot = (guardBotId) => {
        return !!guardBotId && !!options.payload &&
            String(guardBotId) === String(options.payload.userId);
    };
    const getCurrentGuardBotId = async() => {
        if (!('chatId' in options.payload))
            return undefined;
        const full = await backend.profile.getFull({peerId: options.payload.chatId.toPeerId(true)});
        return backend.model.peer.guardBotPeerId(full)?.toUserId();
    };
    const confirmGuardChange = async() => {
        var _a;
        if (!snapshot.showGuardBot ||
            !snapshot.addAsAdmin ||
            !snapshot.guardBotEnabled)
            return;
        const guardBotId = await getCurrentGuardBotId();
        if (isThisBot(guardBotId))
            return;
        await ((_a = actions.confirm) === null || _a === void 0 ? void 0 : _a.call(actions, guardBotId ? 'guard-replace' : 'guard-enable'));
    };
    const applyGuardChange = async() => {
        var _a;
        if (!snapshot.showGuardBot || !snapshot.addAsAdmin)
            return;
        const guardBotId = await getCurrentGuardBotId();
        const isCurrent = isThisBot(guardBotId);
        if (snapshot.guardBotEnabled === isCurrent)
            return;
        try {
            const payload = options.payload;
            if (snapshot.guardBotEnabled) {
                await backend.invites.setJoinRequestRequired({peerId: payload.chatId.toPeerId(true), enabled: true, options: { guardBotId: payload.userId }});
            }
            else {
                await backend.invites.setJoinRequestRequired({peerId: payload.chatId.toPeerId(true), enabled: backend.model.peer.isJoinRequest(chat), options: { clearGuardBot: true }});
            }
        }
        catch (error) {
            (_a = actions.onError) === null || _a === void 0 ? void 0 : _a.call(actions, error);
            throw error;
        }
    };
    const saveAdmin = async() => {
        var _a, _b, _c, _d, _e, _f;
        if (kind === 'community') {
            const payload = options.payload;
            if (!snapshot.canEdit)
                return;
            if (!participant || backend.model.participant.role(participant) !== ParticipantRole.ADMIN) {
                await ((_a = actions.confirm) === null || _a === void 0 ? void 0 : _a.call(actions, 'community-promote'));
            }
            const rights = takeOutAdminRights(snapshot.fields, {
                chat: community,
                originalRights,
                preserveUnhandledRights: true
            });
            const result = await backend.chats.editAdmin({peerId: payload.communityId.toPeerId(true), memberPeerId: participant || payload.participantId, rights, rank: backend.model.participant.role(participant) === ParticipantRole.ADMIN ? participant.rank || '' : '', returnParticipant: true});
            const updatedParticipant = isChannelParticipant(result) ? result : isChannelParticipant(participant) ? participant : backend.model.participant.createAdmin({
                canEdit: true,
                userId: payload.participantId.toUserId(),
                promotedBy: myId.toUserId(),
                date: Math.floor(Date.now() / 1000),
                rights
            });
            await ((_b = payload.onUpdated) === null || _b === void 0 ? void 0 : _b.call(payload, updatedParticipant));
            return;
        }
        const payload = options.payload;
        if (!snapshot.canEdit)
            return;
        await confirmGuardChange();
        let rights = takeOutAdminRights(snapshot.fields, {
            chat: chat,
            originalRights,
            preserveUnhandledRights: false
        });
        if (payload.addingBot && !snapshot.addAsAdmin) {
            await backend.bots.addToChat({botPeerId: payload.userId, chatPeerId: payload.chatId.toPeerId(true), startParam: payload.addingBot.startParam});
            (_c = actions.setInnerPeer) === null || _c === void 0 ? void 0 : _c.call(actions, payload.chatId.toPeerId(true));
            return;
        }
        if (payload.addingBot) {
            rights = backend.model.peer.limitBotAdminRights(chat, rights);
            if (!payload.addingBot.existingAdmin) {
                await ((_d = actions.confirm) === null || _d === void 0 ? void 0 : _d.call(actions, 'add-bot'));
            }
        }
        const result = await backend.chats.editAdmin({peerId: payload.chatId.toPeerId(true), memberPeerId: participant, rights, rank: snapshot.rank});
        const targetChatId = typeof result === 'number' ? result : payload.chatId;
        await applyGuardChange();
        if (((_e = payload.addingBot) === null || _e === void 0 ? void 0 : _e.sendStartAfterAdmin) && payload.addingBot.startParam) {
            await backend.bots.start({botPeerId: payload.userId, chatPeerId: targetChatId?.toPeerId(true), startParam: payload.addingBot.startParam});
        }
        if (payload.addingBot) {
            (_f = actions.setInnerPeer) === null || _f === void 0 ? void 0 : _f.call(actions, targetChatId.toPeerId(true));
        }
    };
    const saveRestriction = async() => {
        const payload = options.payload;
        const previousRank = (participant === null || participant === void 0 ? void 0 : participant.rank) || '';
        const nextRank = snapshot.memberRank.trim();
        await backend.chats.editBanned({peerId: payload.chatId.toPeerId(true), memberPeerId: participant, bannedRights: takeOutBannedRights(snapshot.fields, snapshot.duration, originalBannedRights)});
        if (snapshot.memberRankEnabled && nextRank !== previousRank) {
            await backend.chats.editMemberRank({peerId: payload.chatId.toPeerId(true), memberPeerId: participant, rank: nextRank});
        }
    };
    const runSave = async(callback, force = false) => {
        var _a;
        if (disposed || snapshot.isSaving || !snapshot.isReady || (!force && !snapshot.hasChanges))
            return false;
        snapshot.isSaving = true;
        emit();
        try {
            await (actions.limit ? actions.limit(callback) : callback());
            if (!disposed)
                options.tab.close();
            return true;
        }
        catch (error) {
            (_a = actions.onError) === null || _a === void 0 ? void 0 : _a.call(actions, error);
            throw error;
        }
        finally {
            snapshot.isSaving = false;
            emitChange();
        }
    };
    const startChat = async() => {
        const payload = options.payload;
        const [loadedChat, isChannelValue, chatPeer, user] = await Promise.all([
            backend.chats.getChat(payload.chatId),
            backend.chats.isChannel(payload.chatId),
            backend.peers.get(payload.chatId.toPeerId(true)),
            backend.peers.get(payload.userId.toPeerId(false))
        ]);
        const group = backend.model.peer.isAnyGroup(chatPeer);
        if (disposed)
            return;
        chat = loadedChat;
        isGroup = group;
        participant = payload.participant;
        snapshot.user = user;
        snapshot.chat = chat;
        snapshot.isAdminMode = !!payload.editingAdmin;
        snapshot.canEdit = snapshot.isAdminMode ? backend.model.participant.canEditAdmin(chat, participant, myId) : true;
        snapshot.isCreator = backend.model.participant.isCreator(participant);
        snapshot.isAdmin = backend.model.participant.isAdmin(participant);
        snapshot.canTransferOwnership = kind === 'chat' && backend.model.peer.isCreator(chat) &&
            !snapshot.isCreator &&
            snapshot.canEdit &&
            !!user &&
            !backend.model.peer.isBot(user);
        newAdmin = snapshot.isAdminMode && !snapshot.isAdmin;
        if (!snapshot.isAdminMode) {
            originalBannedRights = getChatRestrictionRights(chat, participant);
            snapshot.fields = createRestrictionPermissionFields({
                chat,
                rights: originalBannedRights,
                participant,
                forChat: false
            });
            snapshot.duration = backend.model.participant.bannedUntil(originalBannedRights) || BANNED_RIGHTS_UNTIL_FOREVER;
            const bannedParticipant = backend.model.participant.isBannedRecord(participant) ? participant : undefined;
            snapshot.canClearException = !!bannedParticipant;
            const targetIsSelf = backend.model.participant.peerId(participant) === myId;
            snapshot.memberRankEnabled = isGroup &&
                !!participant &&
                !snapshot.isAdmin &&
                (targetIsSelf ? backend.model.peer.hasRights(chat, ChatRight.EDIT_RANK) : backend.model.peer.hasRights(chat, ChatRight.MANAGE_RANKS));
            snapshot.memberRank = (participant === null || participant === void 0 ? void 0 : participant.rank) || '';
            const removedByPeerId = backend.model.participant.removedByPeerId(bannedParticipant);
            if (removedByPeerId) {
                snapshot.restrictedBy = {
                    peerId: removedByPeerId,
                    date: bannedParticipant.date
                };
            }
            initialDraft = currentDraft();
        }
        else {
            originalRights = payload.initialAdminRights || (backend.model.participant.isChannelParticipant(participant) && backend.model.participant.isAdmin(participant) ?
                backend.model.participant.adminRights(participant) : undefined);
            snapshot.fields = createAdminPermissionFields({
                chat,
                participant,
                rights: originalRights,
                canEdit: snapshot.canEdit
            });
            snapshot.canDismiss = !snapshot.isCreator && snapshot.canEdit && snapshot.isAdmin &&
                backend.model.participant.peerId(participant) !== myId;
            snapshot.rankEnabled = isGroup && snapshot.canEdit;
            snapshot.rankLabel = snapshot.isCreator ? 'Chat.OwnerBadge' : 'ChatAdmin';
            snapshot.rank = (participant === null || participant === void 0 ? void 0 : participant.rank) || '';
            snapshot.showAddAsAdmin = !!(payload.addingBot &&
                !isChannelValue &&
                !payload.addingBot.existingAdmin);
            snapshot.addAsAdmin = true;
            initialDraft = snapshot.isAdmin ? currentDraft() : undefined;
            if (isChannelValue &&
                backend.model.peer.isBotGuard(user) &&
                snapshot.canEdit &&
                payload.userId !== myId) {
                const guardBotId = await getCurrentGuardBotId();
                snapshot.guardBotId = guardBotId;
                snapshot.showGuardBot = true;
                snapshot.guardBotEnabled = isThisBot(guardBotId);
                if (snapshot.isAdmin)
                    initialDraft = currentDraft();
            }
        }
        snapshot.isReady = true;
        snapshot.isLoading = false;
        emitChange();
    };
    const startCommunity = async() => {
        const payload = options.payload;
        let loadedCommunity = await backend.chats.getChat(payload.communityId);
        if (disposed)
            return;
        if (!backend.model.peer.isCommunity(loadedCommunity) || backend.model.peer.isForbidden(loadedCommunity)) {
            await backend.communities.reloadCommunity(payload.communityId);
            loadedCommunity = await backend.chats.getChat(payload.communityId);
        }
        if (disposed)
            return;
        if (!backend.model.peer.isCommunity(loadedCommunity) || backend.model.peer.isForbidden(loadedCommunity) || !payload.participantId.isUser()) {
            options.tab.close();
            return;
        }
        community = loadedCommunity;
        const userId = payload.participantId.toUserId();
        const user = await backend.peers.get(payload.participantId);
        if (disposed)
            return;
        chat = community;
        participant = payload.participant;
        originalRights = backend.model.participant.isChannelParticipant(participant) && backend.model.participant.isAdmin(participant) ? backend.model.participant.adminRights(participant) : undefined;
        const existingAdmin = backend.model.participant.isChannelParticipant(participant) && backend.model.participant.role(participant) === ParticipantRole.ADMIN ? participant : undefined;
        const isSelf = (!!existingAdmin && backend.model.participant.isSelf(existingAdmin)) || payload.participantId === myId;
        const currentUserCanAct = !backend.model.peer.isLeft(community);
        const currentUserIsCreator = currentUserCanAct && backend.model.peer.isCreator(community);
        const currentRights = currentUserCanAct ? backend.model.participant.adminRights(community) : undefined;
        const canGrant = (permission) => {
            return currentUserIsCreator || backend.model.peer.hasRightsFlag(currentRights, permission);
        };
        const canEditParticipant = !backend.model.participant.isCreator(participant) &&
            !isSelf &&
            canGrant(ChatRight.ADD_ADMINS) &&
            (!participant ||
                !existingAdmin ||
                currentUserIsCreator ||
                backend.model.participant.canEdit(existingAdmin) ||
                backend.model.participant.promotedByUserId(existingAdmin)?.toPeerId(false) === myId);
        const communityFields = [{
                key: ChatRight.CHANGE_INFO,
                flags: [ChatRight.CHANGE_INFO],
                text: 'Community.AdminEditInfo',
                checked: originalRights ? getFlagValue(originalRights, ChatRight.CHANGE_INFO) : canGrant(ChatRight.CHANGE_INFO)
            }, {
                key: ChatRight.MANAGE_LINKED_PEERS,
                flags: [ChatRight.MANAGE_LINKED_PEERS],
                text: 'Community.AdminEditChats',
                checked: originalRights ? getFlagValue(originalRights, ChatRight.MANAGE_LINKED_PEERS) : canGrant(ChatRight.MANAGE_LINKED_PEERS)
            }, {
                key: ChatRight.BAN_USERS,
                flags: [ChatRight.BAN_USERS],
                text: 'Community.AdminBanMembers',
                checked: originalRights ? getFlagValue(originalRights, ChatRight.BAN_USERS) : canGrant(ChatRight.BAN_USERS)
            }, {
                key: ChatRight.ADD_ADMINS,
                flags: [ChatRight.ADD_ADMINS],
                text: 'Community.AdminAddAdmins',
                checked: originalRights ? getFlagValue(originalRights, ChatRight.ADD_ADMINS) : false
            }];
        snapshot.kind = 'community';
        snapshot.isAdminMode = true;
        snapshot.user = user;
        snapshot.community = community;
        snapshot.canEdit = canEditParticipant;
        snapshot.canDismiss = !!existingAdmin && canEditParticipant;
        snapshot.isAdmin = !!participant && backend.model.participant.isAdmin(participant);
        snapshot.isCreator = backend.model.participant.isCreator(participant);
        snapshot.fields = createAdminPermissionFields({
            chat: community,
            participant,
            rights: originalRights,
            canEdit: canEditParticipant,
            canGrant,
            fields: communityFields,
            preserveUnhandledRights: true
        });
        snapshot.rank = (existingAdmin === null || existingAdmin === void 0 ? void 0 : existingAdmin.rank) || '';
        newAdmin = !originalRights;
        initialDraft = snapshot.isAdmin ? currentDraft() : undefined;
        snapshot.isReady = true;
        snapshot.isLoading = false;
        emitChange();
    };
    return {
        start: async() => {
            var _a;
            if (started || disposed)
                return;
            started = true;
            try {
                if (kind === 'community')
                    await startCommunity();
                else
                    await startChat();
            }
            catch (error) {
                if (disposed)
                    return;
                snapshot.error = error;
                snapshot.isLoading = false;
                (_a = actions.onError) === null || _a === void 0 ? void 0 : _a.call(actions, error);
                emit();
            }
        },
        subscribe(listener) {
            listeners.add(listener);
            listener(Object.assign(Object.assign({}, snapshot), { fields: snapshot.fields.map((field) => (Object.assign({}, field))) }));
            return () => listeners.delete(listener);
        },
        getSnapshot: () => (Object.assign(Object.assign({}, snapshot), { fields: snapshot.fields.map((field) => (Object.assign({}, field))) })),
        setField(key, checked) {
            const field = snapshot.fields.find((item) => item.key === key);
            if (!field || field.disabled)
                return;
            if (field.isParent) {
                snapshot.fields.forEach((item) => {
                    if (item.parentKey === key && !item.disabled)
                        item.checked = checked;
                });
                field.checked = snapshot.fields
                    .filter((item) => item.parentKey === key)
                    .every((item) => item.checked);
            }
            else {
                field.checked = checked;
                if (field.parentKey) {
                    const parent = snapshot.fields.find((item) => item.key === field.parentKey);
                    if (parent) {
                        parent.checked = snapshot.fields
                            .filter((item) => item.parentKey === field.parentKey)
                            .every((item) => item.checked);
                    }
                }
            }
            emitChange();
        },
        setDuration(duration) {
            snapshot.duration = duration;
            emitChange();
        },
        setRank(rank) {
            if (!snapshot.rankEnabled)
                return;
            snapshot.rank = rank;
            emitChange();
        },
        setMemberRank(rank) {
            if (!snapshot.memberRankEnabled)
                return;
            snapshot.memberRank = rank;
            emitChange();
        },
        setAddAsAdmin(enabled) {
            if (!snapshot.showAddAsAdmin)
                return;
            snapshot.addAsAdmin = enabled;
            emitChange();
        },
        setGuardBotEnabled(enabled) {
            if (!snapshot.showGuardBot)
                return;
            snapshot.guardBotEnabled = enabled;
            emitChange();
        },
        save: () => runSave(() => snapshot.isAdminMode ? saveAdmin() : saveRestriction()),
        transferOwnership: () => runSave(async() => {
            var _a;
            if (!snapshot.canTransferOwnership)
                return;
            await ((_a = actions.confirm) === null || _a === void 0 ? void 0 : _a.call(actions, 'transfer-owner'));
            await (actions.transferOwnership === null || actions.transferOwnership === void 0 ? void 0 : actions.transferOwnership({
                chatId: options.payload.chatId,
                userId: backend.model.participant.peerId(participant)
            }));
        }, true),
        dismiss: () => runSave(async() => {
            var _a, _b;
            if (!snapshot.canDismiss)
                return;
            if (kind === 'community') {
                const payload = options.payload;
                await ((_a = actions.confirm) === null || _a === void 0 ? void 0 : _a.call(actions, 'community-dismiss'));
                const result = await backend.chats.editAdmin({peerId: payload.communityId.toPeerId(true), memberPeerId: participant || payload.participantId, rights: backend.model.input.chatAdminRights(), rank: '', returnParticipant: true});
                await ((_b = payload.onUpdated) === null || _b === void 0 ? void 0 : _b.call(payload, isChannelParticipant(result) ? result : backend.model.participant.createMember({
                    userId: payload.participantId.toUserId(),
                    date: Math.floor(Date.now() / 1000)
                })));
            }
            else {
                const payload = options.payload;
                await backend.chats.editAdmin({peerId: payload.chatId.toPeerId(true), memberPeerId: participant, rights: backend.model.input.chatAdminRights(), rank: ''});
            }
        }, true),
        clearException: () => runSave(async() => {
            if (kind !== 'chat' || !backend.model.participant.isBannedRecord(participant))
                return;
            const payload = options.payload;
            await backend.chats.clearMemberRestrictions(payload.chatId.toPeerId(true), participant);
        }, true),
        removeFromChat: () => runSave(async() => {
            var _a;
            if (kind !== 'chat')
                return;
            const payload = options.payload;
            await ((_a = actions.confirm) === null || _a === void 0 ? void 0 : _a.call(actions, 'remove-from-chat'));
            await backend.chats.removeMember(payload.chatId.toPeerId(true), participant);
        }, true),
        dispose() {
            disposed = true;
            listeners.clear();
            options.tab.setConfirmationGuard(undefined);
        }
    };
}
