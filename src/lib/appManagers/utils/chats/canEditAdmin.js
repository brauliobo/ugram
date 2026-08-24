import { isParticipantCreator } from '@lib/appManagers/utils/chats/isParticipantAdmin';
export default function canEditAdmin(chat, participant, myId) {
    const isCreator = isParticipantCreator(participant);
    const myUserId = myId.toUserId();
    const promotedBy = (participant === null || participant === void 0 ? void 0 : participant.promoted_by) ||
        (participant === null || participant === void 0 ? void 0 : participant.inviter_id);
    return !!chat.pFlags.creator ||
        (!isCreator && (!promotedBy || promotedBy === myUserId));
}
