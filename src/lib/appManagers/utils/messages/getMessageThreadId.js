import { GENERAL_TOPIC_ID } from '@appManagers/constants';
import getPeerId from '@appManagers/utils/peers/getPeerId';
export default function getMessageThreadId(message, { isForum = false, isBotforum = false } = {}) {
    var _a;
    let threadId;
    const replyTo = message.reply_to;
    const savedPeerId = message.saved_peer_id && getPeerId(message.saved_peer_id);
    if (savedPeerId) {
        threadId = savedPeerId;
    }
    else if ((replyTo === null || replyTo === void 0 ? void 0 : replyTo._) === 'messageReplyHeader' && (!isForum && !isBotforum || replyTo.pFlags.forum_topic)) {
        threadId = replyTo.reply_to_top_id || replyTo.reply_to_msg_id;
    }
    else if (isForum || isBotforum) {
        if (message._ === 'messageService' && ((_a = message.action) === null || _a === void 0 ? void 0 : _a._) === 'messageActionTopicCreate') {
            threadId = message.mid;
        }
        else if (isForum) {
            threadId = GENERAL_TOPIC_ID;
        }
    }
    return threadId;
}
