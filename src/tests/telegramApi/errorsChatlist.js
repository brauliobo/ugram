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
  }
};
