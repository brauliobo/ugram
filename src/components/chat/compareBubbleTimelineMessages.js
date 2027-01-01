import backend from '@backend';
import {getMid, getTimelineDate} from '@components/chat/utils';
export default function compareBubbleTimelineMessages(message1, message2) {
    const isEphemeral1 = backend.model.message.isEphemeral(message1);
    const isEphemeral2 = backend.model.message.isEphemeral(message2);
    if (!isEphemeral1 && !isEphemeral2) {
        return getMid(message1) - getMid(message2);
    }
    const timestampDiff = getTimelineDate(message1) - getTimelineDate(message2);
    if (timestampDiff) {
        return timestampDiff;
    }
    if (isEphemeral1 && isEphemeral2) {
        return (message1.ephemeral_order || backend.model.message.id(message1)) -
            (message2.ephemeral_order || backend.model.message.id(message2));
    }
    return isEphemeral1 ? 1 : -1;
}
