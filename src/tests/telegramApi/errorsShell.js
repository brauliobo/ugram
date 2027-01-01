export const SHELL_ERRORS = {
  'contacts.search': {
    SEARCH_QUERY_EMPTY: 400
  },
  'contacts.resolveUsername': {
    USERNAME_NOT_OCCUPIED: 400,
    USERNAME_INVALID: 400
  },
  'messages.searchGlobal': {
    SEARCH_QUERY_EMPTY: 400,
    FOLDER_ID_INVALID: 400
  },
  'channels.searchPosts': {
    SEARCH_QUERY_EMPTY: 400
  },
  'messages.checkChatInvite': {
    INVITE_HASH_EMPTY: 400,
    INVITE_HASH_EXPIRED: 400,
    INVITE_HASH_INVALID: 400
  },
  'messages.importChatInvite': {
    INVITE_HASH_EMPTY: 400,
    INVITE_HASH_EXPIRED: 400,
    INVITE_HASH_INVALID: 400,
    USERS_TOO_MUCH: 400,
    USER_ALREADY_PARTICIPANT: 400,
    CHANNELS_TOO_MUCH: 400
  },
  'messages.getSearchResultsCalendar': {
    PEER_ID_INVALID: 400,
    FILTER_NOT_SUPPORTED: 400
  },
  'messages.getSearchResultsPositions': {
    PEER_ID_INVALID: 400,
    FILTER_NOT_SUPPORTED: 400
  },
  'channels.getSendAs': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    PEER_ID_INVALID: 400
  },
  'channels.getParticipants': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400
  }
};
