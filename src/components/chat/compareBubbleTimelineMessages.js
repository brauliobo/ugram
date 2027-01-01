import backend from '@backend';
import {getTimelineDate} from '@components/chat/utils';
function getMessageId(message) {
    return backend.model.participant.isAdminLogEvent(message) ? +message.id : message.mid;
}
export default function compareBubbleTimelineMessages(message1, message2) {
    const isEphemeral1 = backend.model.message.isEphemeral(message1);
    const isEphemeral2 = backend.model.message.isEphemeral(message2);
    if (!isEphemeral1 && !isEphemeral2) {
        return getMessageId(message1) - getMessageId(message2);
    }
    const timestampDiff = getTimelineDate(message1) - getTimelineDate(message2);
    if (timestampDiff) {
        return timestampDiff;
    }
    if (isEphemeral1 && isEphemeral2) {
        return (message1.ephemeral_order || message1.mid) -
            (message2.ephemeral_order || message2.mid);
    }
    return isEphemeral1 ? 1 : -1;
}
