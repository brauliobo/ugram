/** Documented errors of the bot and inline bot methods (core.telegram.org/method/<name>). */
export const BOT_ERRORS = {
  'ephemeral.sendMessage': {CHAT_WRITE_FORBIDDEN: 403},
  'ephemeral.deleteMessage': {MESSAGE_ID_INVALID: 400},
  'ephemeral.editMessage': {MESSAGE_ID_INVALID: 400},
  'ephemeral.getCallbackAnswer': {MESSAGE_ID_INVALID: 400},
  'ephemeral.reportMessage': {MESSAGE_ID_INVALID: 400},
  'messages.startBot': {
    BOT_INVALID: 400,
    CHAT_ADMIN_REQUIRED: 400,
    PEER_ID_INVALID: 400,
    START_PARAM_INVALID: 400
  },
  'messages.getBotCallbackAnswer': {
    BOT_RESPONSE_TIMEOUT: 503,
    DATA_INVALID: 400,
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.getInlineBotResults': {
    BOT_INLINE_DISABLED: 400,
    BOT_INVALID: 400,
    BOT_RESPONSE_TIMEOUT: 503,
    PEER_ID_INVALID: 400,
    QUERY_TOO_SHORT: 400,
    USER_ID_INVALID: 400
  },
  'messages.sendInlineBotResult': {
    BOT_INLINE_DISABLED: 400,
    BOT_RESPONSE_TIMEOUT: 503,
    CHAT_WRITE_FORBIDDEN: 403,
    MEDIA_EMPTY: 400,
    MESSAGE_EMPTY: 400,
    PEER_ID_INVALID: 400,
    QUERY_ID_INVALID: 400,
    RESULT_ID_EMPTY: 400,
    RESULT_ID_EXPIRED: 400,
    RESULT_ID_INVALID: 400
  },
  'messages.requestUrlAuth': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    URL_AUTH_INVALID: 400
  },
  'messages.acceptUrlAuth': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    URL_AUTH_INVALID: 400
  },
  'messages.declineUrlAuth': {
    URL_AUTH_INVALID: 400
  },
  'messages.sendBotRequestedPeer': {
    BUTTON_ID_INVALID: 400,
    CHAT_ADMIN_INVITE_REQUIRED: 400,
    PEER_ID_INVALID: 400
  }
};
