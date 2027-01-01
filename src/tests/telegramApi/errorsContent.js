export const CONTENT_ERRORS = {
  'messages.sendReaction': {
    BROADCAST_FORBIDDEN: 400,
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    REACTION_INVALID: 400,
    REACTIONS_TOO_MANY: 400
  },
  'messages.sendPaidReaction': {
    BALANCE_TOO_LOW: 400,
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    RANDOM_ID_DUPLICATE: 400,
    REACTION_INVALID: 400
  },
  'messages.togglePaidReactionPrivacy': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.getMessageReactionsList': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.getMessagesReactions': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    PEER_ID_INVALID: 400
  },
  'messages.setDefaultReaction': {
    REACTION_INVALID: 400
  },
  'messages.getUnreadReactions': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    PEER_ID_INVALID: 400
  },
  'messages.readReactions': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    PEER_ID_INVALID: 400
  },
  'messages.readMentions': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    PEER_ID_INVALID: 400
  },
  'messages.getMessageReadParticipants': {
    CHAT_ID_INVALID: 400,
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    USER_ID_INVALID: 400
  },
  'messages.readMessageContents': {
    MESSAGE_ID_INVALID: 400
  },
  'channels.readMessageContents': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    MESSAGE_ID_INVALID: 400
  },
  'messages.sendMedia': {
    CHAT_WRITE_FORBIDDEN: 403,
    MEDIA_INVALID: 400,
    MESSAGE_EMPTY: 400,
    PEER_ID_INVALID: 400,
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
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
  },
  'messages.getWebPage': {
    WEBPAGE_NOT_FOUND: 400
  },
  'messages.getRichMessage': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  }
};
