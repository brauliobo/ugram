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
    CHANNEL_PRIVATE: 400,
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
  },
  'chatlists.exportChatlistInvite': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    CHATLIST_EXCLUDE_INVALID: 400,
    CHATLISTS_TOO_MUCH: 400,
    CHAT_ADMIN_REQUIRED: 400,
    FILTER_ID_INVALID: 400,
    FILTER_NOT_SUPPORTED: 400,
    INVITE_PEERS_TOO_MUCH: 400,
    PEERS_LIST_EMPTY: 400
  },
  'chatlists.getExportedInvites': {
    FILTER_ID_INVALID: 400,
    FILTER_NOT_SUPPORTED: 400
  },
  'chatlists.editExportedInvite': {
    CHAT_ADMIN_REQUIRED: 400,
    FILTER_ID_INVALID: 400,
    FILTER_NOT_SUPPORTED: 400,
    INVITE_PEERS_TOO_MUCH: 400,
    INVITE_SLUG_EMPTY: 400,
    INVITE_SLUG_EXPIRED: 400,
    PEERS_LIST_EMPTY: 400
  },
  'chatlists.deleteExportedInvite': {
    FILTER_ID_INVALID: 400,
    INVITE_SLUG_EMPTY: 400,
    INVITE_SLUG_EXPIRED: 400
  },
  'chatlists.checkChatlistInvite': {
    INVITE_SLUG_EMPTY: 400,
    INVITE_SLUG_EXPIRED: 400
  },
  'chatlists.joinChatlistInvite': {
    CHATLISTS_TOO_MUCH: 400,
    DIALOG_FILTERS_TOO_MUCH: 400,
    INVITE_SLUG_EMPTY: 400,
    INVITE_SLUG_EXPIRED: 400,
    PEERS_LIST_EMPTY: 400
  },
  'chatlists.getChatlistUpdates': {
    FILTER_ID_INVALID: 400,
    FILTER_NOT_SUPPORTED: 400
  },
  'chatlists.joinChatlistUpdates': {
    FILTER_ID_INVALID: 400,
    FILTER_NOT_SUPPORTED: 400,
    PEERS_LIST_EMPTY: 400
  },
  'chatlists.hideChatlistUpdates': {
    FILTER_ID_INVALID: 400,
    FILTER_NOT_SUPPORTED: 400
  },
  'chatlists.getLeaveChatlistSuggestions': {
    FILTER_ID_INVALID: 400,
    FILTER_NOT_SUPPORTED: 400
  },
  'chatlists.leaveChatlist': {
    FILTER_ID_INVALID: 400,
    FILTER_NOT_SUPPORTED: 400
  },
  'messages.getSavedDialogs': {
    SAVED_ID_EMPTY: 400
  },
  'messages.getSavedDialogsByID': {
    PEER_ID_INVALID: 400,
    SAVED_ID_EMPTY: 400
  },
  'messages.getSavedHistory': {
    PEER_ID_INVALID: 400,
    SAVED_ID_EMPTY: 400
  },
  'messages.readSavedHistory': {
    PEER_ID_INVALID: 400,
    SAVED_ID_EMPTY: 400
  },
  'messages.toggleSavedDialogPin': {
    PEER_ID_INVALID: 400,
    PINNED_DIALOGS_TOO_MUCH: 400
  },
  'messages.reorderPinnedSavedDialogs': {
    PEER_ID_INVALID: 400
  },
  'messages.toggleSuggestedPostApproval': {
    BALANCE_TOO_LOW: 400,
    CHAT_ADMIN_REQUIRED: 400,
    MSG_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    SCHEDULE_DATE_INVALID: 400
  },
  'communities.toggleCommunityCollapsedInDialogs': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400
  },
  'communities.getParticipantJoinedChats': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    USER_ID_INVALID: 400
  },
  'messages.requestChatJoinWebView': {
    QUERY_ID_INVALID: 400,
    USER_BOT_INVALID: 400
  },
  'communities.create': {
    CHANNELS_TOO_MUCH: 400,
    CHAT_ABOUT_TOO_LONG: 400,
    CHAT_ADMIN_REQUIRED: 400,
    CHAT_TITLE_EMPTY: 400,
    PEER_ID_INVALID: 400
  },
  'communities.togglePeerLink': {
    CHANNEL_INVALID: 400,
    CHAT_ADMIN_REQUIRED: 400,
    COMMUNITY_PEERS_TOO_MUCH: 400,
    COMMUNITY_REQUEST_CREATED: 400,
    PEER_ID_INVALID: 400
  },
  'communities.togglePeerLinkRequestApproval': {
    CHANNEL_INVALID: 400,
    CHAT_ADMIN_REQUIRED: 400,
    COMMUNITY_PEERS_TOO_MUCH: 400,
    PEER_ID_INVALID: 400
  },
  'communities.toggleAllPeerLinkRequestApproval': {
    CHANNEL_INVALID: 400,
    CHAT_ADMIN_REQUIRED: 400,
    COMMUNITY_PEERS_TOO_MUCH: 400
  },
  'communities.toggleParticipantBanned': {
    CHANNEL_INVALID: 400,
    CHAT_ADMIN_REQUIRED: 400,
    PEER_ID_INVALID: 400,
    USER_CREATOR: 400
  }
};
