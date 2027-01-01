export const POLL_ERRORS = {
  'messages.sendVote': {
    MESSAGE_ID_INVALID: 400,
    MESSAGE_POLL_CLOSED: 400,
    OPTION_INVALID: 400,
    PEER_ID_INVALID: 400,
    POLL_COUNTRIES_ISO2_RESTRICTED: 400,
    POLL_SUBSCRIBERS_ONLY: 400,
    REVOTE_NOT_ALLOWED: 400
  },
  'messages.getPollResults': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.getPollVotes': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.addPollAnswer': {
    MESSAGE_ID_INVALID: 400,
    MESSAGE_POLL_CLOSED: 400,
    OPTION_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.deletePollAnswer': {
    MESSAGE_ID_INVALID: 400,
    MESSAGE_POLL_CLOSED: 400,
    OPTION_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.toggleTodoCompleted': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.appendTodoList': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'stats.getPollStats': {
    CHAT_ADMIN_REQUIRED: 400,
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'stats.loadAsyncGraph': {
    GRAPH_EXPIRED_RELOAD: 400,
    GRAPH_INVALID_RELOAD: 400
  }
};
