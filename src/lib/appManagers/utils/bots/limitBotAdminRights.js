import { BOT_ADMIN_RIGHTS } from '@appManagers/utils/bots/constants';
import mergeBotAdminRights from '@appManagers/utils/bots/mergeBotAdminRights';
export default function limitBotAdminRights(chat, rights) {
    const normalized = mergeBotAdminRights(rights);
    if (chat._ === 'chat' || chat.pFlags.creator) {
        return normalized;
    }
    const editableRights = chat.admin_rights;
    const pFlags = {};
    BOT_ADMIN_RIGHTS.forEach((flag) => {
        if (normalized.pFlags[flag] && (editableRights === null || editableRights === void 0 ? void 0 : editableRights.pFlags[flag])) {
            pFlags[flag] = true;
        }
    });
    return {
        _: 'chatAdminRights',
        pFlags
    };
}
