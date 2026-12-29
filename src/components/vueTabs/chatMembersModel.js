import hasRights from '@appManagers/utils/chats/hasRights';
import canEditAdmin from '@appManagers/utils/chats/canEditAdmin';
import {formatDate} from '@helpers/date';
import {isParticipantAdmin, isParticipantCreator} from '@lib/appManagers/utils/chats/isParticipantAdmin';

export function getChatMemberRoleBadge(participant, t) {
    if(!participant) return '';
    if(participant._ === 'channelParticipantCreator' || participant._ === 'chatParticipantCreator') {
        return participant.rank || t('Creator');
    }
    if(participant._ === 'channelParticipantAdmin' || participant._ === 'chatParticipantAdmin') {
        return participant.rank || t('Admin');
    }
    return '';
}

export function formatChatMemberSubtitle(participant, t) {
    if(!participant) return '';
    const date = participant.date;
    if(typeof date === 'number' && Number.isFinite(date) && date > 0) {
        const formatted = formatDate(new Date(date * 1000), {
            withTime: true,
            shortMonth: true
        })?.textContent?.trim();
        if(formatted) {
            return t('PeerInfo.JoinedAt', [formatted]);
        }
    }
    if(participant._ === 'channelParticipantCreator' || participant._ === 'chatParticipantCreator') {
        return t('Creator');
    }
    return '';
}
export function getChatMemberActions(options) {
    const { canChangePermissions, canManageAdmins, chat, myId, participant, peerId } = options;
    const actions = [{ key: 'message', label: 'SendMessage' }];
    if (canManageAdmins && !isParticipantAdmin(participant)) {
        actions.push({ key: 'promote', label: 'SetAsAdmin' });
    }
    if (isParticipantAdmin(participant) && canEditAdmin(chat, participant, myId)) {
        actions.push({ key: 'promote', label: 'EditAdminRights' });
    }
    const isBanned = participant._ === 'channelParticipantBanned' && participant.pFlags.left;
    if (canChangePermissions && (participant._ === 'channelParticipant' ||
        participant._ === 'chatParticipant' ||
        (participant._ === 'channelParticipantBanned' && !participant.pFlags.left))) {
        actions.push({ key: 'restrict', label: 'KickFromSupergroup' });
    }
    if (canChangePermissions &&
        peerId !== myId &&
        !isParticipantCreator(participant) &&
        (!isParticipantAdmin(participant) || canEditAdmin(chat, participant, myId)) &&
        (participant._ === 'channelParticipant' || !isBanned)) {
        actions.push({ danger: true, key: 'remove', label: 'KickFromGroup' });
    }
    return actions;
}
export function getChatMembersState(chat, isBroadcast, channelFull, hiddenMembersGroupSizeMin, rights = {}) {
    var _a;
    const participantsCount = chat.participants_count;
    return {
        titleKey: isBroadcast ? 'PeerInfo.Subscribers' : 'GroupMembers',
        canAddMembers: hasRights(chat, 'invite_users'),
        canHideMembers: !isBroadcast &&
            participantsCount >= hiddenMembersGroupSizeMin &&
            hasRights(chat, 'just_admin'),
        participantsHidden: !!((_a = channelFull === null || channelFull === void 0 ? void 0 : channelFull.pFlags) === null || _a === void 0 ? void 0 : _a.participants_hidden),
        canChangePermissions: !!rights.canChangePermissions,
        canManageAdmins: !!rights.canManageAdmins,
        isBroadcast: !!isBroadcast,
        chat
    };
}
function isChatMembersChat(chat) {
    if (chat._ !== 'chat' && chat._ !== 'channel') {
        return false;
    }
    return true;
}
export function createChatMembersController(options) {
    let disposed = false;
    return {
        async load() {
                if (disposed)
                    return;
                const chat = await options.managers.appChatsManager.getChat(options.chatId);
                const isBroadcast = await options.managers.appChatsManager.isBroadcast(options.chatId);
                const channelFull = await Promise.resolve(options.managers.appProfileManager.getChannelFull(options.chatId)).catch(() => undefined);
                const [appConfig, canChangePermissions, canManageAdmins] = await Promise.all([
                    options.managers.getAppConfig(),
                    options.managers.appChatsManager.hasRights(options.chatId, 'change_permissions'),
                    options.managers.appChatsManager.hasRights(options.chatId, 'add_admins')
                ]);
                if (disposed)
                    return;
                if (!isChatMembersChat(chat)) {
                    throw new Error(`Unsupported chat type for members tab: ${chat._}`);
                }
                return getChatMembersState(chat, isBroadcast, channelFull, appConfig.hidden_members_group_size_min || 0, {
                    canChangePermissions,
                    canManageAdmins
                });
            },
        async toggleParticipantsHidden(enabled) {
                if (disposed)
                    return;
                await options.managers.appChatsManager.toggleParticipantsHidden(options.chatId, enabled);
            },
        dispose() {
            disposed = true;
        }
    };
}
