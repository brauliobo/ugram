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
  }
};
