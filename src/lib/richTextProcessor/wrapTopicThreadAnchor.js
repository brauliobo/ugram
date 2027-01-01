import wrapTelegramUrlToAnchor from '@lib/richTextProcessor/wrapTelegramUrlToAnchor';
import backend from '@backend';

export default function wrapTopicThreadAnchor({peerId, threadId, lastMsgId}) {
  return wrapTelegramUrlToAnchor('t.me/c/' +
    peerId.toChatId() +
    (threadId ? '/' + backend.model.message.serverId(threadId) : '') +
    (lastMsgId ? '/' + backend.model.message.serverId(lastMsgId) : ''));
}
