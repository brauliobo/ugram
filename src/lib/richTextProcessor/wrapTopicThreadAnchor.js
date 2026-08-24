import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import wrapTelegramUrlToAnchor from '@lib/richTextProcessor/wrapTelegramUrlToAnchor';
export default function wrapTopicThreadAnchor({ peerId, threadId, lastMsgId }) {
    return wrapTelegramUrlToAnchor('t.me/c/' +
        peerId.toChatId() +
        (threadId ? '/' + getServerMessageId(threadId) : '') +
        (lastMsgId ? '/' + getServerMessageId(lastMsgId) : ''));
}
