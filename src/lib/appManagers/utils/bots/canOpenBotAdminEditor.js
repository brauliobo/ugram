import hasRights from '@appManagers/utils/chats/hasRights';
export default function canOpenBotAdminEditor(chat, participantMissing) {
    return !participantMissing ||
        (chat._ === 'channel' && !!chat.pFlags.broadcast) ||
        hasRights(chat, 'invite_users');
}
