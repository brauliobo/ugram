import { CHAT_LEGACY_ADMIN_RIGHTS } from '@appManagers/utils/chats/constants';
import { isParticipantAdmin } from '@appManagers/utils/chats/isParticipantAdmin';
import mergeBotAdminRights from '@appManagers/utils/bots/mergeBotAdminRights';
export default function getBotExistingAdminRights(chat, participant) {
    if (!isParticipantAdmin(participant)) {
        return;
    }
    return mergeBotAdminRights(chat._ === 'chat' ?
        CHAT_LEGACY_ADMIN_RIGHTS :
        participant.admin_rights);
}
