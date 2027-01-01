import {BOT_ERRORS} from './errorsBots.js';
import {CALL_ERRORS} from './errorsCalls.js';
import {CHATLIST_ERRORS} from './errorsChatlist.js';
import {GROUP_ERRORS} from './errorsGroups.js';
import {MEDIA_ERRORS} from './errorsMedia.js';
import {PAYMENT_ERRORS} from './errorsPayments.js';
import {SHELL_ERRORS} from './errorsShell.js';
import {POLL_ERRORS} from './errorsPolls.js';
import {REACTION_ERRORS} from './errorsReactions.js';
import {RICH_TEXT_ERRORS} from './errorsRichText.js';
import {STORY_ERRORS} from './errorsStories.js';
import {SETTINGS_ERRORS} from './errorsSettings.js';

/**
 * Documented Telegram API RPC errors by method (core.telegram.org/api/errors).
 * Any error raised by a mock handler or injected via `failNext` is checked
 * against this table so tests never invent non-existent Telegram errors.
 */

const UNIVERSAL_ERROR_PATTERNS = [
  {code: 420, pattern: /^FROZEN_METHOD_INVALID$/},
  {code: 420, pattern: /^FLOOD_WAIT_\d+$/},
  {code: 420, pattern: /^SLOWMODE_WAIT_\d+$/},
  {code: 420, pattern: /^2FA_CONFIRM_WAIT_\d+$/},
  {code: 403, pattern: /^ALLOW_PAYMENT_REQUIRED_\d+$/},
  {code: 303, pattern: /^(PHONE|NETWORK|USER|STATS|FILE)_MIGRATE_\d+$/},
  {code: 401, pattern: /^AUTH_KEY_UNREGISTERED$/},
  {code: 401, pattern: /^AUTH_KEY_INVALID$/},
  {code: 401, pattern: /^SESSION_REVOKED$/},
  {code: 401, pattern: /^SESSION_EXPIRED$/},
  {code: 401, pattern: /^USER_DEACTIVATED$/},
  {code: 401, pattern: /^USER_DEACTIVATED_BAN$/},
  {code: 400, pattern: /^FILE_REFERENCE_EXPIRED$/},
  {code: 400, pattern: /^FILE_REFERENCE_INVALID$/},
  {code: 400, pattern: /^INPUT_USER_DEACTIVATED$/},
  {code: 500, pattern: /^RPC_CALL_FAIL$/},
  {code: 503, pattern: /^TIMEOUT$/}
];

const METHOD_ERRORS = {
  ...BOT_ERRORS,
  'account.getAuthorizationForm': {BOT_INVALID: 400},
  'account.acceptAuthorization': {BOT_INVALID: 400},
  'account.getPasswordSettings': {PASSWORD_HASH_INVALID: 400, SRP_ID_INVALID: 400},
  'account.saveSecureValue': {SECURE_SECRET_REQUIRED: 400, PHONE_VERIFICATION_NEEDED: 400, EMAIL_VERIFICATION_NEEDED: 400},
  'account.verifyPhone': {PHONE_CODE_EXPIRED: 400, PHONE_NUMBER_INVALID: 400, PHONE_CODE_INVALID: 400},
  'messages.composeMessageWithAI': {AICOMPOSE_FLOOD_PREMIUM: 400},
  'messages.translateText': {MSG_ID_INVALID: 400, PEER_ID_INVALID: 400, TRANSLATE_REQ_FAILED: 500},
  'messages.transcribeAudio': {MSG_ID_INVALID: 400, MSG_VOICE_MISSING: 400, PEER_ID_INVALID: 400, TRANSCRIPTION_FAILED: 400},
  ...CALL_ERRORS,
  ...CHATLIST_ERRORS,
  ...GROUP_ERRORS,
  ...MEDIA_ERRORS,
  ...PAYMENT_ERRORS,
  ...SHELL_ERRORS,
  ...POLL_ERRORS,
  ...REACTION_ERRORS,
  ...RICH_TEXT_ERRORS,
  ...STORY_ERRORS,
  ...SETTINGS_ERRORS,
  'auth.sendCode': {
    PHONE_NUMBER_INVALID: 400,
    PHONE_NUMBER_BANNED: 400,
    PHONE_NUMBER_FLOOD: 400,
    PHONE_NUMBER_APP_SIGNUP_FORBIDDEN: 400,
    API_ID_INVALID: 400,
    API_ID_PUBLISHED_FLOOD: 400
  },
  'auth.signIn': {
    PHONE_CODE_EMPTY: 400,
    PHONE_CODE_EXPIRED: 400,
    PHONE_CODE_INVALID: 400,
    PHONE_NUMBER_INVALID: 400,
    PHONE_NUMBER_UNOCCUPIED: 400,
    SESSION_PASSWORD_NEEDED: 401
  },
  'auth.resendCode': {
    PHONE_CODE_EXPIRED: 400,
    PHONE_NUMBER_INVALID: 400,
    SEND_CODE_UNAVAILABLE: 406
  },
  'auth.cancelCode': {
    PHONE_CODE_EXPIRED: 400,
    PHONE_NUMBER_INVALID: 400
  },
  'auth.reportMissingCode': {
    PHONE_CODE_EXPIRED: 400,
    PHONE_NUMBER_INVALID: 400
  },
  'auth.resetLoginEmail': {
    PHONE_CODE_EXPIRED: 400,
    PHONE_NUMBER_INVALID: 400,
    TASK_ALREADY_EXISTS: 400
  },
  'auth.checkPassword': {
    PASSWORD_HASH_INVALID: 400,
    SRP_ID_INVALID: 400,
    SRP_PASSWORD_CHANGED: 400
  },
  'auth.requestPasswordRecovery': {
    PASSWORD_EMPTY: 400,
    PASSWORD_RECOVERY_NA: 400
  },
  'account.sendChangePhoneCode': {PHONE_NUMBER_OCCUPIED: 400, PHONE_NUMBER_INVALID: 400},
  'account.changePhone': {PHONE_CODE_INVALID: 400, PHONE_CODE_EXPIRED: 400},
  'account.sendConfirmPhoneCode': {HASH_INVALID: 400},
  'account.confirmPhone': {PHONE_CODE_INVALID: 400, PHONE_CODE_EXPIRED: 400},
  'auth.acceptLoginToken': {AUTH_TOKEN_INVALID: 400, AUTH_TOKEN_EXPIRED: 400},
  'auth.checkPaidAuth': {PHONE_CODE_EXPIRED: 400},
  'auth.checkRecoveryPassword': {CODE_INVALID: 400},
  'auth.recoverPassword': {
    CODE_EMPTY: 400,
    CODE_INVALID: 400,
    PASSWORD_RECOVERY_EXPIRED: 400,
    PASSWORD_RECOVERY_NA: 400
  },
  'auth.exportLoginToken': {
    SESSION_PASSWORD_NEEDED: 401
  },
  'auth.importLoginToken': {
    AUTH_TOKEN_EXPIRED: 400,
    AUTH_TOKEN_INVALID: 400,
    SESSION_PASSWORD_NEEDED: 401
  },
  'auth.importWebTokenAuthorization': {
    AUTH_TOKEN_EXPIRED: 400,
    AUTH_TOKEN_INVALID: 400,
    SESSION_PASSWORD_NEEDED: 401
  },
  'auth.finishPasskeyLogin': {
    PASSKEY_CREDENTIAL_NOT_FOUND: 400,
    SESSION_PASSWORD_NEEDED: 401
  },
  'account.deleteAccount': {
    '2FA_RECENT_CONFIRM': 420
  },
  'auth.signUp': {
    PHONE_CODE_EMPTY: 400,
    FIRSTNAME_INVALID: 400,
    LASTNAME_INVALID: 400,
    PHONE_CODE_EXPIRED: 400,
    PHONE_CODE_INVALID: 400,
    PHONE_NUMBER_OCCUPIED: 400,
    PHONE_NUMBER_FLOOD: 400
  },
  'users.getSavedMusic': {
    USER_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'bots.getBotRecommendations': {
    BOT_INVALID: 400,
    USER_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'fragment.getCollectibleInfo': {
    COLLECTIBLE_INVALID: 400,
    COLLECTIBLE_NOT_FOUND: 400
  },
  'channels.setMainProfileTab': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    CHAT_ADMIN_REQUIRED: 403
  },
  'account.saveMusic': {
    DOCUMENT_INVALID: 400
  },
  'messages.getForumTopics': {
    CHANNEL_FORUM_MISSING: 400,
    CHANNEL_INVALID: 400
  },
  'account.getNotifySettings': {PEER_ID_INVALID: 400},
  'messages.deleteQuickReplyMessages': {SHORTCUT_INVALID: 400},
  'messages.getHistory': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    CHAT_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    USER_ID_INVALID: 400,
    MSG_ID_INVALID: 400
  },
  'messages.getDialogs': {
    FOLDER_ID_INVALID: 400,
    OFFSET_PEER_ID_INVALID: 400
  },
  'messages.sendMessage': {
    PEER_ID_INVALID: 400,
    USER_ID_INVALID: 400,
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    CHAT_WRITE_FORBIDDEN: 403,
    CHAT_SEND_PLAIN_FORBIDDEN: 403,
    MESSAGE_EMPTY: 400,
    MESSAGE_TOO_LONG: 400,
    REPLY_MESSAGE_ID_INVALID: 400,
    SCHEDULE_DATE_TOO_LATE: 400,
    SCHEDULE_TOO_MUCH: 400,
    USER_IS_BLOCKED: 403,
    BALANCE_TOO_LOW: 400,
    SHORTCUT_INVALID: 400,
    PREMIUM_ACCOUNT_REQUIRED: 403
  },
  'messages.editMessage': {
    MESSAGE_ID_INVALID: 400,
    MESSAGE_NOT_MODIFIED: 400,
    MESSAGE_EDIT_TIME_EXPIRED: 400,
    MESSAGE_AUTHOR_REQUIRED: 403,
    MESSAGE_EMPTY: 400,
    MESSAGE_TOO_LONG: 400,
    PEER_ID_INVALID: 400,
    CHAT_ADMIN_REQUIRED: 400
  },
  'messages.getMessageEditData': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    CHAT_ADMIN_REQUIRED: 400
  },
  'messages.updatePinnedMessage': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    CHAT_ADMIN_REQUIRED: 400
  },
  'messages.deleteMessages': {
    MESSAGE_DELETE_FORBIDDEN: 403,
    MESSAGE_ID_INVALID: 400
  },
  'messages.forwardMessages': {
    CHAT_FORWARDS_RESTRICTED: 400,
    CHAT_WRITE_FORBIDDEN: 403,
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    USER_ID_INVALID: 400,
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    RANDOM_ID_DUPLICATE: 500
  },
  'channels.exportMessageLink': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    MESSAGE_ID_INVALID: 400
  },
  'messages.getOutboxReadDate': {
    MESSAGE_ID_INVALID: 400,
    MESSAGE_TOO_OLD: 400,
    PEER_ID_INVALID: 400,
    USER_ID_INVALID: 400,
    USER_PRIVACY_RESTRICTED: 403,
    YOUR_PRIVACY_RESTRICTED: 403
  },
  'messages.report': {
    MESSAGE_ID_INVALID: 400,
    OPTION_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.reportSpam': {
    PEER_ID_INVALID: 400
  },
  'channels.reportSpam': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    CHAT_ADMIN_REQUIRED: 400,
    USER_ID_INVALID: 400
  },
  'messages.getFactCheck': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.editFactCheck': {
    CHAT_ADMIN_REQUIRED: 400,
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.deleteFactCheck': {
    CHAT_ADMIN_REQUIRED: 400,
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.getAvailableEffects': {},
  'messages.getScheduledMessages': {
    CHAT_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.sendScheduledMessages': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400,
    SCHEDULE_TOO_MUCH: 400
  },
  'messages.deleteScheduledMessages': {
    MESSAGE_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'channels.deleteMessages': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    MESSAGE_DELETE_FORBIDDEN: 403,
    CHAT_ADMIN_REQUIRED: 400
  },
  'messages.deleteHistory': {
    PEER_ID_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    CHAT_ADMIN_REQUIRED: 400
  },
  'messages.readHistory': {
    PEER_ID_INVALID: 400,
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400
  },
  'channels.readHistory': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400
  },
  'updates.getChannelDifference': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    PERSISTENT_TIMESTAMP_EMPTY: 400,
    PERSISTENT_TIMESTAMP_INVALID: 400,
    PERSISTENT_TIMESTAMP_OUTDATED: 500,
    RANGES_INVALID: 400
  },
  'messages.search': {
    PEER_ID_INVALID: 400,
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400,
    SEARCH_QUERY_EMPTY: 400
  },
  'contacts.addContact': {
    CONTACT_ID_INVALID: 400,
    CONTACT_NAME_EMPTY: 400,
    PEER_ID_INVALID: 400,
    USER_ID_INVALID: 400
  },
  'contacts.deleteContacts': {
    PEER_ID_INVALID: 400,
    USER_ID_INVALID: 400
  },
  'contacts.updateContactNote': {
    USER_ID_INVALID: 400
  },
  'contacts.unblock': {
    PEER_ID_INVALID: 400,
    CONTACT_ID_INVALID: 400,
    USER_ID_INVALID: 400
  },
  'contacts.resolveUsername': {
    USERNAME_INVALID: 400,
    USERNAME_NOT_OCCUPIED: 400
  },
  'account.checkUsername': {
    USERNAME_INVALID: 400,
    USERNAME_OCCUPIED: 400,
    USERNAME_PURCHASE_AVAILABLE: 400
  },
  'account.updateUsername': {
    USERNAME_INVALID: 400,
    USERNAME_OCCUPIED: 400,
    USERNAME_NOT_MODIFIED: 400
  },
  'account.updateProfile': {
    FIRSTNAME_INVALID: 400,
    ABOUT_TOO_LONG: 400
  },
  'account.getPaidMessagesRevenue': {
    USER_ID_INVALID: 400
  },
  'account.toggleNoPaidMessagesException': {
    USER_ID_INVALID: 400
  },
  'users.getUsers': {
    USER_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'users.getFullUser': {
    USER_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'users.getRequirementsToContact': {
    USER_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.getCommonChats': {
    USER_ID_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'contacts.resolvePhone': {
    PHONE_NOT_OCCUPIED: 400,
    PHONE_NUMBER_INVALID: 400
  },
  'channels.getChannels': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400
  },
  'channels.getFullChannel': {
    CHANNEL_INVALID: 400,
    CHANNEL_PRIVATE: 400
  },
  'messages.getStickerSet': {
    STICKERSET_INVALID: 400
  },
  'messages.installStickerSet': {
    STICKERSET_INVALID: 400
  },
  'messages.uninstallStickerSet': {
    STICKERSET_INVALID: 400
  },
  'upload.getFile': {
    LOCATION_INVALID: 400,
    OFFSET_INVALID: 400,
    LIMIT_INVALID: 400,
    FILE_ID_INVALID: 400,
    TIME_TOO_BIG: 400,
    TIME_INVALID: 400,
    GROUPCALL_INVALID: 400,
    GROUPCALL_JOIN_MISSING: 400
  },
  'messages.editQuickReplyShortcut': {
    SHORTCUT_ID_INVALID: 400,
    SHORTCUT_INVALID: 400,
    SHORTCUT_OCCUPIED: 400
  },
  'messages.deleteQuickReplyShortcut': {
    SHORTCUT_ID_INVALID: 400,
    SHORTCUT_INVALID: 400
  },
  'messages.reorderQuickReplies': {
    SHORTCUT_ID_INVALID: 400
  },
  'messages.getQuickReplyMessages': {
    SHORTCUT_ID_INVALID: 400
  },
  'messages.sendQuickReplyMessages': {
    PEER_ID_INVALID: 400,
    SHORTCUT_ID_INVALID: 400
  },
  'account.sendVerifyEmailCode': {EMAIL_NOT_ALLOWED: 400},
  'account.verifyEmail': {CODE_INVALID: 400, EMAIL_VERIFY_EXPIRED: 400},
  'account.updatePasswordSettings': {
    EMAIL_UNCONFIRMED_6: 400,
    PASSWORD_HASH_INVALID: 400,
    SRP_ID_INVALID: 400
  },
  'account.confirmPasswordEmail': {
    CODE_INVALID: 400,
    EMAIL_HASH_EXPIRED: 400
  },
  'account.resetWebAuthorization': {HASH_INVALID: 400},
  'account.resetAuthorization': {
    FRESH_RESET_AUTHORISATION_FORBIDDEN: 406,
    HASH_INVALID: 400
  },
  'messages.requestWebView': {
    BOT_INVALID: 400,
    BOT_WEBVIEW_DISABLED: 400,
    PEER_ID_INVALID: 400,
    URL_INVALID: 400
  },
  'messages.getPreparedInlineMessage': {
    BOT_INVALID: 400,
    MESSAGE_ID_INVALID: 400,
    USER_BOT_INVALID: 400
  },
  'messages.requestMainWebView': {
    BOT_INVALID: 400,
    PEER_ID_INVALID: 400
  },
  'messages.getAttachMenuBot': {
    BOT_INVALID: 400
  }
};

export class TelegramRpcError extends Error {
  constructor(code, type) {
    super(`Telegram RPC error ${code}: ${type}`);
    this.code = code;
    this.type = type;
  }
}

export function createRpcError(method, type) {
  if(method === 'account.initTakeoutSession' && /^TAKEOUT_INIT_DELAY_\d+$/.test(type)) {
    return new TelegramRpcError(420, type);
  }
  if(method === 'stories.sendStory' && /^STORY_SEND_FLOOD_\d+$/.test(type)) {
    return new TelegramRpcError(420, type);
  }
  for(const u of UNIVERSAL_ERROR_PATTERNS) {
    if(u.pattern.test(type)) {
      return new TelegramRpcError(u.code, type);
    }
  }
  const methodTable = METHOD_ERRORS[method];
  if(methodTable && Object.hasOwn(methodTable, type)) {
    return new TelegramRpcError(methodTable[type], type);
  }
  throw new Error(
    `Undocumented Telegram error "${type}" for method "${method}". Add it to src/tests/telegramApi/errors.js only if documented on core.telegram.org/api/errors.`
  );
}
