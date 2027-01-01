import {createManagerService, requireTelegramProxy} from '../transport';

export const forumsBindings = Object.freeze({
  setEnabled: ['appChatsManager', 'toggleForum', (peerId, enabled) => [peerId.toChatId(), enabled]],
  setViewAsMessages: ['appChatsManager', 'toggleViewForumAsMessages', (peerId, enabled) => [peerId.toChatId(), enabled]],
  getUnreadCount: ['dialogsStorage', 'getForumUnreadCount'],
  getTopic: ['dialogsStorage', 'getTopic'],
  reviewSuggestedPost: ['monoforumDialogsStorage', 'toggleSuggestedPostApproval', ({scheduleDate, ...rest}) => [{...rest, scheduleTimestamp: scheduleDate}]],
  createTopic: ['appMessagesManager', 'createForumTopic'],
  editTopic: ['appMessagesManager', 'editForumTopic'],
  reorderPinnedTopics: ['appMessagesManager', 'reorderPinnedForumTopics', ({peerId, topicIds, force}) => [peerId, topicIds, force]]
});

export function createForumsService(context) {
  const service = createManagerService(forumsBindings, context);
  return Object.assign(service, {
    peekTopic: (peerId, id) => requireTelegramProxy('forums.peekTopic').getForumTopic(peerId, id)
  });
}
