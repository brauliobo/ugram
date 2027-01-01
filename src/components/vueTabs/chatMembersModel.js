import {formatDate} from '@helpers/date';
import backend from '@backend';
import {ChatRight, ParticipantRole} from '@backend/model';

export function getChatMemberRoleBadge(participant, t) {
    if(!participant) return '';
    const role = backend.model.participant.role(participant);
    if(role === ParticipantRole.CREATOR) {
        return participant.rank || t('Creator');
    }
    if(role === ParticipantRole.ADMIN) {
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
    return '';
}
export function getChatMemberActions(options) {
    const { canChangePermissions, canManageAdmins, chat, myId, participant, peerId } = options;
    const actions = [{ key: 'message', label: 'SendMessage' }];
    if (canManageAdmins && !backend.model.participant.isAdmin(participant)) {
        actions.push({ key: 'promote', label: 'SetAsAdmin' });
    }
    if (backend.model.participant.isAdmin(participant) && backend.model.participant.canEditAdmin(chat, participant, myId)) {
        actions.push({ key: 'promote', label: 'EditAdminRights' });
    }
    const isBanned = backend.model.participant.isBanned(participant);
    if (canChangePermissions && (backend.model.participant.isRegularMember(participant) ||
        (backend.model.participant.isBannedRecord(participant) && !backend.model.participant.isLeft(participant)))) {
        actions.push({ key: 'restrict', label: 'KickFromSupergroup' });
    }
    if (canChangePermissions &&
        peerId !== myId &&
        !backend.model.participant.isCreator(participant) &&
        (!backend.model.participant.isAdmin(participant) || backend.model.participant.canEditAdmin(chat, participant, myId)) &&
        (backend.model.participant.isRegularChannelMember(participant) || !isBanned)) {
        actions.push({ danger: true, key: 'remove', label: 'KickFromGroup' });
    }
    return actions;
}
export function getChatMembersState(chat, isBroadcast, channelFull, hiddenMembersGroupSizeMin, rights = {}) {
    const participantsCount = backend.model.peer.reportedParticipantsCount(chat);
    return {
        titleKey: isBroadcast ? 'PeerInfo.Subscribers' : 'GroupMembers',
        canAddMembers: backend.model.peer.hasRights(chat, ChatRight.INVITE_USERS),
        canHideMembers: !isBroadcast &&
            participantsCount >= hiddenMembersGroupSizeMin &&
            backend.model.peer.hasRights(chat, ChatRight.JUST_ADMIN),
        participantsHidden: backend.model.peer.areParticipantsHidden(channelFull),
        canChangePermissions: !!rights.canChangePermissions,
        canManageAdmins: !!rights.canManageAdmins,
        isBroadcast: !!isBroadcast,
        chat
    };
}
function isChatMembersChat(chat) {
    return (backend.model.peer.isChat(chat) || backend.model.peer.isChannel(chat)) && !backend.model.peer.isForbidden(chat);
}
export function createChatMembersController(options) {
    let disposed = false;
    return {
        async load() {
                if (disposed)
                    return;
                const chat = await backend.chats.getChat(options.chatId);
                const isBroadcast = await backend.chats.isBroadcast(options.chatId);
                const channelFull = await Promise.resolve(backend.profile.getFull({peerId: options.chatId.toPeerId(true)})).catch(() => undefined);
                const [appConfig, canChangePermissions, canManageAdmins] = await Promise.all([
                    backend.session.getAppConfig(),
                    backend.chats.hasRights(options.chatId, ChatRight.CHANGE_PERMISSIONS),
                    backend.chats.hasRights(options.chatId, ChatRight.ADD_ADMINS)
                ]);
                if (disposed)
                    return;
                if(!isChatMembersChat(chat)) {
                    throw new Error(`Unsupported chat type for members tab: ${backend.model.peer.kind(chat)}`);
                }
                return getChatMembersState(chat, isBroadcast, channelFull, appConfig.hidden_members_group_size_min || 0, {
                    canChangePermissions,
                    canManageAdmins
                });
            },
        async toggleParticipantsHidden(enabled) {
                if (disposed)
                    return;
                await backend.chats.setParticipantsHidden(options.chatId.toPeerId(true), enabled);
            },
        dispose() {
            disposed = true;
        }
    };
}
