import { REPLIES_PEER_ID, VERIFICATION_CODES_BOT_ID } from '@appManagers/constants';
import hasBotAdminRights from '@appManagers/utils/bots/hasBotAdminRights';
export default function getAddBotToChatAction(user, userFull) {
    const userId = +(user === null || user === void 0 ? void 0 : user.id);
    if (!(user === null || user === void 0 ? void 0 : user.pFlags.bot) ||
        user.pFlags.support ||
        userId === REPLIES_PEER_ID ||
        userId === VERIFICATION_CODES_BOT_ID) {
        return;
    }
    const canAddToGroup = !user.pFlags.bot_nochats;
    const canManageGroup = hasBotAdminRights(userFull === null || userFull === void 0 ? void 0 : userFull.bot_group_admin_rights);
    const canAddToChannel = hasBotAdminRights(userFull === null || userFull === void 0 ? void 0 : userFull.bot_broadcast_admin_rights);
    if (!canAddToGroup && !canAddToChannel) {
        return;
    }
    if (canAddToGroup && canAddToChannel) {
        return {
            text: 'BotAddToGroupOrChannel',
            about: canManageGroup ? 'BotAddToGroupOrChannelAbout' : 'BotAddToChannelAbout',
            pickerTitle: 'SelectChat'
        };
    }
    if (canAddToChannel) {
        return {
            text: 'AddToChannel',
            about: 'BotAddToChannelAbout',
            pickerTitle: 'SelectChat'
        };
    }
    return {
        text: 'AddToGroup',
        about: canManageGroup ? 'BotAddToGroupAbout' : undefined,
        pickerTitle: 'BotChooseGroup'
    };
}
