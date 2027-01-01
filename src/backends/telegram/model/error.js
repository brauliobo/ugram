import {BackendErrorKind} from '@backend/model/kinds.js';

const kinds = new Map([
  ['INVITE_REQUEST_SENT', BackendErrorKind.INVITE_PENDING],
  ['USERS_TOO_MUCH', BackendErrorKind.MEMBER_LIMIT],
  ['GROUP_FULL', BackendErrorKind.MEMBER_LIMIT],
  ['CHANNEL_PRIVATE', BackendErrorKind.INACCESSIBLE],
  ['CHANNEL_PUBLIC_GROUP_NA', BackendErrorKind.INACCESSIBLE],
  ['USER_BANNED_IN_CHANNEL', BackendErrorKind.INACCESSIBLE],
  ['ACCESS_DENIED', BackendErrorKind.INACCESSIBLE],
  ['USER_PRIVACY_RESTRICTED', BackendErrorKind.INVITE_RESTRICTED],
  ['CHAT_ADMIN_REQUIRED', BackendErrorKind.ADMIN_REQUIRED],
  ['SUMMARY_FLOOD_PREMIUM', BackendErrorKind.SUMMARY_QUOTA],
  ['YOUR_PRIVACY_RESTRICTED', BackendErrorKind.READ_RECEIPTS_PRIVATE],
  ['VOICE_MESSAGES_FORBIDDEN', BackendErrorKind.VOICE_RESTRICTED],
  ['OFFLINE', BackendErrorKind.OFFLINE],
  ['COMMUNITY_PEERS_TOO_MUCH', BackendErrorKind.COMMUNITY_LIMIT],
  ['TOPIC_NOT_MODIFIED', BackendErrorKind.UNCHANGED],
  ['BOOST_NOT_MODIFIED', BackendErrorKind.UNCHANGED],
  ['PINNED_DIALOGS_TOO_MUCH', BackendErrorKind.PIN_LIMIT],
  ['PINNED_TOO_MUCH', BackendErrorKind.PIN_LIMIT],
  ['BALANCE_TOO_LOW', BackendErrorKind.INSUFFICIENT_FUNDS],
  ['CHANNELS_TOO_MUCH', BackendErrorKind.MEMBERSHIP_LIMIT],
  ['NO_USER', BackendErrorKind.CONTACT_NOT_FOUND],
  ['MESSAGE_DELETE_FORBIDDEN', BackendErrorKind.DELETE_RESTRICTED],
  ['BOT_PRECHECKOUT_TIMEOUT', BackendErrorKind.CHECKOUT_TIMEOUT],
  ['TMP_PASSWORD_INVALID', BackendErrorKind.PAYMENT_AUTH_EXPIRED],
  ['MESSAGE_ID_REQUIRED', BackendErrorKind.MESSAGE_REQUIRED],
  ['DIALOG_FILTERS_TOO_MUCH', BackendErrorKind.FOLDER_LIMIT],
  ['CHATLISTS_TOO_MUCH', BackendErrorKind.FOLDER_LIMIT],
  ['CHATLIST_INVITES_TOO_MUCH', BackendErrorKind.INVITE_LINK_LIMIT],
  ['BOOSTS_REQUIRED', BackendErrorKind.BOOST_REQUIRED],
  ['FORM_EXPIRED', BackendErrorKind.CHECKOUT_EXPIRED],
  ['STORY_ID_TOO_MANY', BackendErrorKind.STORY_LIMIT],
  ['USERNAME_PURCHASE_AVAILABLE', BackendErrorKind.HANDLE_FOR_SALE],
  ['USERNAME_INVALID', BackendErrorKind.INVALID_HANDLE],
  ['USERNAME_OCCUPIED', BackendErrorKind.HANDLE_TAKEN],
  ['USERNAME_NOT_OCCUPIED', BackendErrorKind.HANDLE_NOT_FOUND],
  ['USERNAMES_ACTIVE_TOO_MUCH', BackendErrorKind.HANDLE_LIMIT],
  ['BOT_BUSINESS_MISSING', BackendErrorKind.BOT_UNSUPPORTED],
  ['FILTER_NOT_SUPPORTED', BackendErrorKind.FOLDER_UNSHAREABLE],
  ['QUERY_ID_INVALID', BackendErrorKind.REQUEST_EXPIRED],
  ['SLUG_INVALID', BackendErrorKind.INVALID_INVOICE],
  ['CHAT_ADMIN_INVITE_REQUIRED', BackendErrorKind.INVITE_PERMISSION_REQUIRED],
  ['PEER_ID_INVALID', BackendErrorKind.INVALID_PEER],
  ['USER_NOT_PARTICIPANT', BackendErrorKind.NOT_MEMBER],
  ['PREMIUM_ACCOUNT_REQUIRED', BackendErrorKind.PREMIUM_REQUIRED],
  ['PREMIUM_GIFTED_NOT_ALLOWED', BackendErrorKind.GIFTED_PREMIUM_RESTRICTED],
  ['PREMIUM_GIFTED_USERS', BackendErrorKind.GIFTED_PREMIUM_RESTRICTED],
  ['GROUPCALL_INVALID', BackendErrorKind.CALL_LINK_UNAVAILABLE],
  ['GROUPCALL_FORBIDDEN', BackendErrorKind.CALL_LINK_UNAVAILABLE],
  ['INVITE_HASH_EXPIRED', BackendErrorKind.CALL_LINK_UNAVAILABLE],
  ['INVITE_SLUG_EXPIRED', BackendErrorKind.CALL_LINK_UNAVAILABLE],
  ['GROUPCALL_SSRC_DUPLICATE_MUCH', BackendErrorKind.CALL_LINK_UNAVAILABLE],
  ['RINGTONE_DURATION_TOO_LONG', BackendErrorKind.AUDIO_TOO_LONG],
  ['RINGTONE_SIZE_TOO_BIG', BackendErrorKind.AUDIO_TOO_LARGE],
  ['RINGTONE_MIME_INVALID', BackendErrorKind.UNSUPPORTED_AUDIO]
]);

const wait = /^(SLOWMODE|FLOOD(?:_PREMIUM)?)_WAIT(?:_(\d+))?$/;

export default Object.freeze({
  kind(error) {
    const match = wait.exec(error?.type);
    if(match) return match[1] === 'SLOWMODE' ? BackendErrorKind.SLOW_MODE : BackendErrorKind.RATE_LIMIT;
    return kinds.get(error?.type) ?? BackendErrorKind.UNKNOWN;
  },
  retryAfterSeconds(error) {
    const match = wait.exec(error?.type);
    if(match) return Number(match[2] ?? error.seconds) || undefined;
  }
});
