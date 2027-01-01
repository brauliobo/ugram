import {createManagerService, invokeTelegramManager, requireTelegramProxy} from '../transport';

export const forumsBindings = Object.freeze({
  setEnabled: ['appChatsManager', 'toggleForum', (peerId, enabled) => [peerId.toChatId(), enabled]],
  setViewAsMessages: ['appChatsManager', 'toggleViewForumAsMessages', (peerId, enabled) => [peerId.toChatId(), enabled]],
  getUnreadCount: ['dialogsStorage', 'getForumUnreadCount'],
  reviewSuggestedPost: ['monoforumDialogsStorage', 'toggleSuggestedPostApproval', ({scheduleDate, ...rest}) => [{...rest, scheduleTimestamp: scheduleDate}]],
  createTopic: ['appMessagesManager', 'createForumTopic'],
  editTopic: ['appMessagesManager', 'editForumTopic'],
  reorderPinnedTopics: ['appMessagesManager', 'reorderPinnedForumTopics', ({peerId, topicIds, force}) => [peerId, topicIds, force]]
});

export function createForumsService(context) {
  const service = createManagerService(forumsBindings, context);
  return Object.assign(service, {
    getTopic({peerId, topicId, fresh, cachedOnly}) {
      const method = cachedOnly ? 'getForumTopic' : fresh ? 'getForumTopicById' : 'getForumTopicOrReload';
      return invokeTelegramManager('dialogsStorage', method, [peerId, topicId], context);
    },
    peekTopic: (peerId, id) => requireTelegramProxy('forums.peekTopic', context).getForumTopic(peerId, id)
  });
}
