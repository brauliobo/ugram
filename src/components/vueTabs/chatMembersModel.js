var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import hasRights from '@appManagers/utils/chats/hasRights';
import canEditAdmin from '@appManagers/utils/chats/canEditAdmin';
import { isParticipantAdmin, isParticipantCreator } from '@lib/appManagers/utils/chats/isParticipantAdmin';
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
        load() {
            return __awaiter(this, void 0, void 0, function* () {
                if (disposed)
                    return;
                const chat = yield options.managers.appChatsManager.getChat(options.chatId);
                const isBroadcast = yield options.managers.appChatsManager.isBroadcast(options.chatId);
                const channelFull = yield Promise.resolve(options.managers.appProfileManager.getChannelFull(options.chatId)).catch(() => undefined);
                const [appConfig, canChangePermissions, canManageAdmins] = yield Promise.all([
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
            });
        },
        toggleParticipantsHidden(enabled) {
            return __awaiter(this, void 0, void 0, function* () {
                if (disposed)
                    return;
                yield options.managers.appChatsManager.toggleParticipantsHidden(options.chatId, enabled);
            });
        },
        dispose() {
            disposed = true;
        }
    };
}
