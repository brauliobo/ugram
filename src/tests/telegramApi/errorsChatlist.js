/** Documented errors of the chatlist, folder, and dialog methods (core.telegram.org/method/<name>). */
export const CHATLIST_ERRORS = {
  'messages.toggleDialogPin': {
    CHANNEL_PRIVATE: 400,
    PEER_ID_INVALID: 400,
    PINNED_DIALOGS_TOO_MUCH: 400
  },
  'messages.reorderPinnedDialogs': {
    PEER_ID_INVALID: 400
  },
  'account.updateNotifySettings': {
    PEER_ID_INVALID: 400,
    SETTINGS_INVALID: 400
  },
  'messages.markDialogUnread': {
    PEER_ID_INVALID: 400
  },
  'folders.editPeerFolders': {
    CHANNEL_PRIVATE: 400,
    FOLDER_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.updateDialogFilter': {
    CHANNEL_INVALID: 400,
    CHATLIST_EXCLUDE_INVALID: 400,
    FILTER_ID_INVALID: 400,
    FILTER_INCLUDE_EMPTY: 400,
    FILTER_NOT_SUPPORTED: 400,
    FILTER_TITLE_EMPTY: 400,
    PEER_ID_INVALID: 400
  },
  'messages.updateDialogFiltersOrder': {
    FILTER_ID_INVALID: 400
  },
  'messages.toggleDialogFilterTags': {
    PREMIUM_ACCOUNT_REQUIRED: 400
  },
  'messages.getForumTopicsByID': {
    CHANNEL_INVALID: 400,
    TOPICS_EMPTY: 400,
    TOPIC_ID_INVALID: 400
  },
  'messages.readDiscussion': {
    CHANNEL_FORUM_MISSING: 400,
    MSG_ID_INVALID: 400,
    TOPIC_ID_INVALID: 400
  },
  'messages.getDiscussionMessage': {
    CHANNEL_FORUM_MISSING: 400,
    MSG_ID_INVALID: 400,
    TOPIC_ID_INVALID: 400
  },
  'messages.getReplies': {
    CHANNEL_FORUM_MISSING: 400,
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    MSG_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    TOPIC_ID_INVALID: 400
  },
  'messages.createForumTopic': {
    CHANNEL_FORUM_MISSING: 400,
    CHAT_ADMIN_REQUIRED: 400,
    PEER_ID_INVALID: 400
  },
  'messages.editForumTopic': {
    CHANNEL_FORUM_MISSING: 400,
    CHAT_ADMIN_REQUIRED: 400,
    TOPIC_CLOSE_SEPARATELY: 400,
    TOPIC_ID_INVALID: 400,
    TOPIC_NOT_MODIFIED: 400,
    PEER_ID_INVALID: 400
  },
  'messages.updatePinnedForumTopic': {
    CHANNEL_FORUM_MISSING: 400,
    CHAT_ADMIN_REQUIRED: 400,
    PINNED_DIALOGS_TOO_MUCH: 400,
    TOPIC_ID_INVALID: 400
  },
  'messages.reorderPinnedForumTopics': {
    CHANNEL_FORUM_MISSING: 400,
    CHAT_ADMIN_REQUIRED: 400,
    TOPIC_ID_INVALID: 400
  },
  'messages.deleteTopicHistory': {
    CHANNEL_FORUM_MISSING: 400,
    CHAT_ADMIN_REQUIRED: 400,
    TOPIC_ID_INVALID: 400
  },
  'channels.deleteHistory': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    CHAT_ADMIN_REQUIRED: 400
  }
};
