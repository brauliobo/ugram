import combineParticipantBannedRights from '@appManagers/utils/chats/combineParticipantBannedRights';
import canEditAdmin from '@appManagers/utils/chats/canEditAdmin';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import hasRights from '@appManagers/utils/chats/hasRights';
import { isParticipantAdmin, isParticipantCreator } from '@lib/appManagers/utils/chats/isParticipantAdmin';
import { CHAT_LEGACY_ADMIN_RIGHTS } from '@lib/appManagers/utils/chats/constants';
import { BANNED_RIGHTS_UNTIL_FOREVER } from '@lib/appManagers/constants';
import deepEqual from '@helpers/object/deepEqual';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import limitBotAdminRights from '@appManagers/utils/bots/limitBotAdminRights';
import rootScope from '@lib/rootScope';
const isChannel = (chat) => chat._ === 'channel';
const isChat = (chat) => chat._ === 'chat';
function getFlagValue(rights, flag) {
    var _a;
    return !!((_a = rights === null || rights === void 0 ? void 0 : rights.pFlags) === null || _a === void 0 ? void 0 : _a[flag]);
}
function getPermissionField(definition, options) {
    var _a;
    const mainFlag = definition.flags[0];
    const checked = (_a = definition.checked) !== null && _a !== void 0 ? _a : (definition.isParent ? false : options.canGrant ?
        getFlagValue(options.rights, mainFlag) :
        hasRights(options.chat, mainFlag, options.rights));
    let restrictionText = definition.restrictionText;
    if (!restrictionText) {
        if (!options.canEdit) {
            restrictionText = 'EditAdminCantEdit';
        }
        else if (options.applyPermissionRules !== false && (options.canGrant ?
            !options.canGrant(mainFlag) :
            ((isParticipantCreator(options.participant) && mainFlag !== 'anonymous') ||
                !hasRights(options.chat, mainFlag, options.rights)))) {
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
    const broadcast = isChannel(chat) && !!chat.pFlags.broadcast;
    const forum = isChannel(chat) && !!chat.pFlags.forum;
    const definitions = [{
            key: 'change_info',
            flags: ['change_info'],
            text: broadcast ? 'EditAdminChangeChannelInfo' : 'EditAdminChangeGroupInfo'
        }];
    if (broadcast) {
        definitions.push({
            key: 'post_messages_nested',
            flags: [],
            text: 'AdminRights.ManageMessages',
            isParent: true
        }, {
            key: 'post_messages',
            flags: ['post_messages'],
            text: 'EditAdminPostMessages',
            parentKey: 'post_messages_nested'
        }, {
            key: 'edit_messages',
            flags: ['edit_messages'],
            text: 'EditAdminEditMessages',
            parentKey: 'post_messages_nested'
        }, {
            key: 'delete_messages',
            flags: ['delete_messages'],
            text: 'EditAdminDeleteMessages',
            parentKey: 'post_messages_nested'
        }, {
            key: 'post_stories_nested',
            flags: [],
            text: 'AdminRights.ManageStories',
            isParent: true
        }, {
            key: 'post_stories',
            flags: ['post_stories'],
            text: 'AdminRights.PostStories',
            parentKey: 'post_stories_nested'
        }, {
            key: 'edit_stories',
            flags: ['edit_stories'],
            text: 'AdminRights.EditStories',
            parentKey: 'post_stories_nested'
        }, {
            key: 'delete_stories',
            flags: ['delete_stories'],
            text: 'AdminRights.DeleteStories',
            parentKey: 'post_stories_nested'
        });
    }
    else {
        definitions.push({
            key: 'delete_messages',
            flags: ['delete_messages'],
            text: 'EditAdminGroupDeleteMessages'
        }, {
            key: 'ban_users',
            flags: ['ban_users'],
            text: 'EditAdminBanUsers'
        }, {
            key: 'invite_users',
            flags: ['invite_users'],
            text: 'EditAdminAddUsersViaLink'
        }, {
            key: 'pin_messages',
            flags: ['pin_messages'],
            text: 'EditAdminPinMessages'
        });
    }
    if (forum) {
        definitions.push({
            key: 'manage_topics',
            flags: ['manage_topics'],
            text: 'ManageTopicsPermission'
        });
    }
    definitions.push({
        key: 'manage_call',
        flags: ['manage_call'],
        text: broadcast ? 'StartVoipChatPermission' : 'Channel.EditAdmin.ManageCalls'
    });
    if (broadcast) {
        definitions.push({
            key: 'invite_subscribers',
            flags: ['invite_users'],
            text: 'Channel.EditAdmin.PermissionInviteSubscribers'
        }, {
            key: 'manage_direct_messages',
            flags: ['manage_direct_messages'],
            text: 'Channel.EditAdmin.ManageDirectMessages'
        });
    }
    else {
        definitions.push({
            key: 'anonymous',
            flags: ['anonymous'],
            text: 'EditAdminSendAnonymously',
            checked: false
        });
    }
    definitions.push({
        key: 'add_admins',
        flags: ['add_admins'],
        text: 'EditAdminAddAdmins'
    });
    return definitions;
}
export function createAdminPermissionFields(options) {
    const definitions = options.fields || getAdminPermissionDefinitions(options.chat);
    const fields = definitions.map((definition) => getPermissionField(definition, options));
    if (!options.fields) {
        const anonymous = fields.find((field) => field.key === 'anonymous');
        if (anonymous && !options.rights) {
            anonymous.checked = false;
        }
        const addAdmins = fields.find((field) => field.key === 'add_admins');
        if (addAdmins && !options.rights) {
            addAdmins.checked = isParticipantCreator(options.participant);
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
    const participantRights = (participant === null || participant === void 0 ? void 0 : participant._) === 'channelParticipantBanned' ?
        combineParticipantBannedRights(chat, participant.banned_rights) :
        undefined;
    return participantRights || chat.default_banned_rights;
}
export function createRestrictionPermissionFields(options) {
    const mediaFields = [{
            key: 'send_photos',
            flags: ['send_photos'],
            text: 'UserRestrictionsSendPhotos',
            parentKey: 'send_media'
        }, {
            key: 'send_videos',
            flags: ['send_videos'],
            text: 'UserRestrictionsSendVideos',
            parentKey: 'send_media'
        }, {
            key: 'send_stickers',
            flags: ['send_stickers', 'send_gifs'],
            text: 'UserRestrictionsSendStickers',
            parentKey: 'send_media'
        }, {
            key: 'send_audios',
            flags: ['send_audios'],
            text: 'UserRestrictionsSendMusic',
            parentKey: 'send_media'
        }, {
            key: 'send_docs',
            flags: ['send_docs'],
            text: 'UserRestrictionsSendFiles',
            parentKey: 'send_media'
        }, {
            key: 'send_voices',
            flags: ['send_voices'],
            text: 'UserRestrictionsSendVoices',
            parentKey: 'send_media'
        }, {
            key: 'send_roundvideos',
            flags: ['send_roundvideos'],
            text: 'UserRestrictionsSendRound',
            parentKey: 'send_media'
        }, {
            key: 'embed_links',
            flags: ['embed_links'],
            text: 'UserRestrictionsEmbedLinks',
            parentKey: 'send_media'
        }, {
            key: 'send_polls',
            flags: ['send_polls'],
            text: 'UserRestrictionsSendPolls',
            parentKey: 'send_media'
        }];
    const definitions = [{
            key: 'send_plain',
            flags: ['send_plain'],
            text: 'UserRestrictionsSend'
        }, {
            key: 'send_media',
            flags: [],
            text: 'UserRestrictionsSendMedia',
            isParent: true
        }, ...mediaFields, {
            key: 'invite_users',
            flags: ['invite_users'],
            text: 'UserRestrictionsInviteUsers'
        }, {
            key: 'pin_messages',
            flags: ['pin_messages'],
            text: 'UserRestrictionsPinMessages'
        }];
    if (isChannel(options.chat) && options.chat.pFlags.forum) {
        definitions.push({
            key: 'manage_topics',
            flags: ['manage_topics'],
            text: 'CreateTopicsPermission'
        });
    }
    definitions.push({
        key: 'change_info',
        flags: ['change_info'],
        text: 'UserRestrictionsChangeInfo'
    });
    const hasPublicUsername = isChannel(options.chat) && !!getPeerActiveUsernames(options.chat)[0];
    const fields = definitions.map((definition) => {
        var _a;
        const field = getPermissionField(Object.assign(Object.assign({}, definition), { checked: definition.isParent ? false : hasRights(options.chat, definition.flags[0], options.rights) }), {
            chat: options.chat,
            participant: options.participant,
            rights: options.rights,
            canEdit: true,
            applyPermissionRules: false
        });
        const mainFlag = definition.flags[0];
        if (!options.forChat &&
            !!((_a = options.chat.default_banned_rights) === null || _a === void 0 ? void 0 : _a.pFlags[mainFlag])) {
            field.restrictionText = 'UserRestrictionsDisabled';
            field.disabled = true;
        }
        else if (hasPublicUsername &&
            (definition.flags.includes('pin_messages') || definition.flags.includes('change_info'))) {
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
function cloneFlags(rights) {
    return rights ? Object.assign({}, rights.pFlags) : {};
}
export function takeOutAdminRights(fields, options) {
    var _a;
    let rights = {
        _: 'chatAdminRights',
        pFlags: options.preserveUnhandledRights ? cloneFlags(options.originalRights) : {}
    };
    const visibleFlags = new Set();
    fields.forEach((field) => {
        field.flags.forEach((flag) => {
            visibleFlags.add(flag);
            delete rights.pFlags[flag];
        });
        if (field.isParent || !field.checked)
            return;
        field.flags.forEach((flag) => {
            rights.pFlags[flag] = true;
        });
    });
    if (((_a = options.originalRights) === null || _a === void 0 ? void 0 : _a.pFlags.manage_linked_peers) &&
        !visibleFlags.has('manage_linked_peers')) {
        rights.pFlags.manage_linked_peers = true;
    }
    if (isChat(options.chat) && deepEqual(rights, CHAT_LEGACY_ADMIN_RIGHTS)) {
        rights = {
            _: 'chatAdminRights',
            pFlags: Object.assign({}, CHAT_LEGACY_ADMIN_RIGHTS.pFlags)
        };
    }
    rights.pFlags.other = true;
    return rights;
}
export function takeOutBannedRights(fields, untilDate, originalRights) {
    const rights = {
        _: 'chatBannedRights',
        until_date: untilDate,
        pFlags: {}
    };
    const ignoredFlags = new Set(['send_media']);
    const visibleFlags = new Set();
    fields.forEach((field) => {
        field.flags.forEach((flag) => visibleFlags.add(flag));
        if (field.isParent || field.checked)
            return;
        field.flags.forEach((flag) => {
            if (ignoredFlags.has(flag))
                return;
            rights.pFlags[flag] = true;
        });
    });
    if ((originalRights === null || originalRights === void 0 ? void 0 : originalRights.pFlags.manage_linked_peers) && !visibleFlags.has('manage_linked_peers')) {
        rights.pFlags.manage_linked_peers = true;
    }
    return rights;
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
    return !!value && typeof value === 'object' &&
        String(value._).startsWith('channelParticipant');
}
export function createUserPermissionsController(options) {
    const listeners = new Set();
    const actions = options.actions || {};
    const myId = options.myId || rootScope.myId;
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
        const full = await options.managers.appProfileManager.getChannelFull(options.payload.chatId);
        return full === null || full === void 0 ? void 0 : full.guard_bot_id;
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
                await options.managers.appChatsManager.toggleJoinRequest(payload.chatId, true, { guardBotId: payload.userId });
            }
            else {
                await options.managers.appChatsManager.toggleJoinRequest(payload.chatId, !!chat.pFlags.join_request, { clearGuardBot: true });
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
            if (!participant || participant._ !== 'channelParticipantAdmin') {
                await ((_a = actions.confirm) === null || _a === void 0 ? void 0 : _a.call(actions, 'community-promote'));
            }
            const rights = takeOutAdminRights(snapshot.fields, {
                chat: community,
                originalRights,
                preserveUnhandledRights: true
            });
            const result = await options.managers.appChatsManager.editAdmin(payload.communityId, participant || payload.participantId, rights, (participant === null || participant === void 0 ? void 0 : participant._) === 'channelParticipantAdmin' ? participant.rank || '' : '', true);
            const updatedParticipant = isChannelParticipant(result) ? result : isChannelParticipant(participant) ? participant : {
                _: 'channelParticipantAdmin',
                pFlags: { can_edit: true },
                user_id: payload.participantId.toUserId(),
                promoted_by: myId.toUserId(),
                date: Math.floor(Date.now() / 1000),
                admin_rights: rights
            };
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
            await options.managers.appMessagesManager.addBotToChat(payload.userId, payload.chatId, payload.addingBot.startParam);
            (_c = actions.setInnerPeer) === null || _c === void 0 ? void 0 : _c.call(actions, payload.chatId.toPeerId(true));
            return;
        }
        if (payload.addingBot) {
            rights = limitBotAdminRights(chat, rights);
            if (!payload.addingBot.existingAdmin) {
                await ((_d = actions.confirm) === null || _d === void 0 ? void 0 : _d.call(actions, 'add-bot'));
            }
        }
        const result = await options.managers.appChatsManager.editAdmin(payload.chatId, participant, rights, snapshot.rank);
        const targetChatId = typeof result === 'number' ? result : payload.chatId;
        await applyGuardChange();
        if (((_e = payload.addingBot) === null || _e === void 0 ? void 0 : _e.sendStartAfterAdmin) && payload.addingBot.startParam) {
            await options.managers.appMessagesManager.startBot(payload.userId, targetChatId, payload.addingBot.startParam);
        }
        if (payload.addingBot) {
            (_f = actions.setInnerPeer) === null || _f === void 0 ? void 0 : _f.call(actions, targetChatId.toPeerId(true));
        }
    };
    const saveRestriction = async() => {
        const payload = options.payload;
        const previousRank = (participant === null || participant === void 0 ? void 0 : participant.rank) || '';
        const nextRank = snapshot.memberRank.trim();
        await options.managers.appChatsManager.editBanned(payload.chatId, participant, takeOutBannedRights(snapshot.fields, snapshot.duration, originalBannedRights));
        if (snapshot.memberRankEnabled && nextRank !== previousRank) {
            await options.managers.appChatsManager.editParticipantRank(payload.chatId, participant, nextRank);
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
        const [loadedChat, isChannelValue, group, user] = await Promise.all([
            options.managers.appChatsManager.getChat(payload.chatId),
            options.managers.appChatsManager.isChannel(payload.chatId),
            options.managers.appPeersManager.isAnyGroup(payload.chatId.toPeerId(true)),
            options.managers.appUsersManager.getUser(payload.userId)
        ]);
        if (disposed)
            return;
        chat = loadedChat;
        isGroup = group;
        participant = payload.participant;
        snapshot.user = user;
        snapshot.chat = chat;
        snapshot.isAdminMode = !!payload.editingAdmin;
        snapshot.canEdit = snapshot.isAdminMode ? canEditAdmin(chat, participant, myId) : true;
        snapshot.isCreator = isParticipantCreator(participant);
        snapshot.isAdmin = isParticipantAdmin(participant);
        snapshot.canTransferOwnership = kind === 'chat' && !!chat.pFlags.creator &&
            !snapshot.isCreator &&
            snapshot.canEdit &&
            !!user &&
            !user.pFlags.bot;
        newAdmin = snapshot.isAdminMode && !snapshot.isAdmin;
        if (!snapshot.isAdminMode) {
            originalBannedRights = getChatRestrictionRights(chat, participant);
            snapshot.fields = createRestrictionPermissionFields({
                chat,
                rights: originalBannedRights,
                participant,
                forChat: false
            });
            snapshot.duration = (originalBannedRights === null || originalBannedRights === void 0 ? void 0 : originalBannedRights.until_date) || BANNED_RIGHTS_UNTIL_FOREVER;
            const bannedParticipant = (participant === null || participant === void 0 ? void 0 : participant._) === 'channelParticipantBanned' ? participant : undefined;
            snapshot.canClearException = !!bannedParticipant;
            const targetIsSelf = getParticipantPeerId(participant) === myId;
            snapshot.memberRankEnabled = isGroup &&
                !!participant &&
                !snapshot.isAdmin &&
                (targetIsSelf ? hasRights(chat, 'edit_rank') : hasRights(chat, 'manage_ranks'));
            snapshot.memberRank = (participant === null || participant === void 0 ? void 0 : participant.rank) || '';
            if (bannedParticipant === null || bannedParticipant === void 0 ? void 0 : bannedParticipant.kicked_by) {
                snapshot.restrictedBy = {
                    peerId: bannedParticipant.kicked_by.toPeerId(false),
                    date: bannedParticipant.date
                };
            }
            initialDraft = currentDraft();
        }
        else {
            originalRights = payload.initialAdminRights || ((participant === null || participant === void 0 ? void 0 : participant._) === 'channelParticipantAdmin' || (participant === null || participant === void 0 ? void 0 : participant._) === 'channelParticipantCreator' ?
                participant.admin_rights : undefined);
            snapshot.fields = createAdminPermissionFields({
                chat,
                participant,
                rights: originalRights,
                canEdit: snapshot.canEdit
            });
            snapshot.canDismiss = !snapshot.isCreator && snapshot.canEdit && snapshot.isAdmin &&
                getParticipantPeerId(participant) !== myId;
            snapshot.rankEnabled = isGroup && snapshot.canEdit;
            snapshot.rankLabel = snapshot.isCreator ? 'Chat.OwnerBadge' : 'ChatAdmin';
            snapshot.rank = (participant === null || participant === void 0 ? void 0 : participant.rank) || '';
            snapshot.showAddAsAdmin = !!(payload.addingBot &&
                !isChannelValue &&
                !payload.addingBot.existingAdmin);
            snapshot.addAsAdmin = true;
            initialDraft = snapshot.isAdmin ? currentDraft() : undefined;
            if (isChannelValue &&
                user.pFlags.bot_guard &&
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
        let loadedCommunity = await options.managers.appChatsManager.getChat(payload.communityId);
        if (disposed)
            return;
        if ((loadedCommunity === null || loadedCommunity === void 0 ? void 0 : loadedCommunity._) !== 'community') {
            await options.managers.appCommunitiesManager.reloadCommunity(payload.communityId);
            loadedCommunity = await options.managers.appChatsManager.getChat(payload.communityId);
        }
        if (disposed)
            return;
        if ((loadedCommunity === null || loadedCommunity === void 0 ? void 0 : loadedCommunity._) !== 'community' || !payload.participantId.isUser()) {
            options.tab.close();
            return;
        }
        community = loadedCommunity;
        const userId = payload.participantId.toUserId();
        const user = await options.managers.appUsersManager.getUser(userId);
        if (disposed)
            return;
        chat = community;
        participant = payload.participant;
        originalRights = ((participant === null || participant === void 0 ? void 0 : participant._) === 'channelParticipantAdmin' ||
            (participant === null || participant === void 0 ? void 0 : participant._) === 'channelParticipantCreator') ? participant.admin_rights : undefined;
        const existingAdmin = (participant === null || participant === void 0 ? void 0 : participant._) === 'channelParticipantAdmin' ? participant : undefined;
        const isSelf = ((participant === null || participant === void 0 ? void 0 : participant._) === 'channelParticipantAdmin' &&
            !!participant.pFlags.self) || payload.participantId === myId;
        const currentUserCanAct = !community.pFlags.left;
        const currentUserIsCreator = currentUserCanAct && !!community.pFlags.creator;
        const currentRights = currentUserCanAct ? community.admin_rights : undefined;
        const canGrant = (permission) => {
            return currentUserIsCreator || !!(currentRights === null || currentRights === void 0 ? void 0 : currentRights.pFlags)[permission];
        };
        const canEditParticipant = !isParticipantCreator(participant) &&
            !isSelf &&
            canGrant('add_admins') &&
            (!participant ||
                !existingAdmin ||
                currentUserIsCreator ||
                !!existingAdmin.pFlags.can_edit ||
                existingAdmin.promoted_by.toPeerId(false) === myId);
        const communityFields = [{
                key: 'change_info',
                flags: ['change_info'],
                text: 'Community.AdminEditInfo',
                checked: originalRights ? getFlagValue(originalRights, 'change_info') : canGrant('change_info')
            }, {
                key: 'manage_linked_peers',
                flags: ['manage_linked_peers'],
                text: 'Community.AdminEditChats',
                checked: originalRights ? getFlagValue(originalRights, 'manage_linked_peers') : canGrant('manage_linked_peers')
            }, {
                key: 'ban_users',
                flags: ['ban_users'],
                text: 'Community.AdminBanMembers',
                checked: originalRights ? getFlagValue(originalRights, 'ban_users') : canGrant('ban_users')
            }, {
                key: 'add_admins',
                flags: ['add_admins'],
                text: 'Community.AdminAddAdmins',
                checked: originalRights ? getFlagValue(originalRights, 'add_admins') : false
            }];
        snapshot.kind = 'community';
        snapshot.isAdminMode = true;
        snapshot.user = user;
        snapshot.community = community;
        snapshot.canEdit = canEditParticipant;
        snapshot.canDismiss = !!existingAdmin && canEditParticipant;
        snapshot.isAdmin = !!participant && isParticipantAdmin(participant);
        snapshot.isCreator = isParticipantCreator(participant);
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
                userId: getParticipantPeerId(participant)
            }));
        }, true),
        dismiss: () => runSave(async() => {
            var _a, _b;
            if (!snapshot.canDismiss)
                return;
            if (kind === 'community') {
                const payload = options.payload;
                await ((_a = actions.confirm) === null || _a === void 0 ? void 0 : _a.call(actions, 'community-dismiss'));
                const result = await options.managers.appChatsManager.editAdmin(payload.communityId, participant || payload.participantId, { _: 'chatAdminRights', pFlags: {} }, '', true);
                await ((_b = payload.onUpdated) === null || _b === void 0 ? void 0 : _b.call(payload, isChannelParticipant(result) ? result : {
                    _: 'channelParticipant',
                    user_id: payload.participantId.toUserId(),
                    date: Math.floor(Date.now() / 1000)
                }));
            }
            else {
                const payload = options.payload;
                await options.managers.appChatsManager.editAdmin(payload.chatId, participant, { _: 'chatAdminRights', pFlags: {} }, '');
            }
        }, true),
        clearException: () => runSave(async() => {
            if (kind !== 'chat' || !(participant === null || participant === void 0 ? void 0 : participant._) || participant._ !== 'channelParticipantBanned')
                return;
            const payload = options.payload;
            await options.managers.appChatsManager.clearChannelParticipantBannedRights(payload.chatId, participant);
        }, true),
        removeFromChat: () => runSave(async() => {
            var _a;
            if (kind !== 'chat')
                return;
            const payload = options.payload;
            await ((_a = actions.confirm) === null || _a === void 0 ? void 0 : _a.call(actions, 'remove-from-chat'));
            await options.managers.appChatsManager.kickFromChat(payload.chatId, participant);
        }, true),
        dispose() {
            disposed = true;
            listeners.clear();
            options.tab.setConfirmationGuard(undefined);
        }
    };
}
