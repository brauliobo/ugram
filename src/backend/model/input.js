export const SearchFilterKind = Object.freeze({
  EMPTY: 'empty',
  PHOTOS: 'photos',
  VIDEO: 'video',
  PHOTO_VIDEO: 'photo_video',
  DOCUMENT: 'document',
  URL: 'url',
  GIF: 'gif',
  VOICE: 'voice',
  MUSIC: 'music',
  CHAT_PHOTOS: 'chat_photos',
  PHONE_CALLS: 'phone_calls',
  ROUND_VOICE: 'round_voice',
  PINNED: 'pinned',
  UNKNOWN: 'unknown'
});

export const InvoiceKind = Object.freeze({
  CHAT_INVITE_SUBSCRIPTION: 'chat_invite_subscription',
  PREMIUM_GIFT_CODE: 'premium_gift_code',
  PREMIUM_GIFT_STARS: 'premium_gift_stars',
  STAR_GIFT: 'star_gift',
  STAR_GIFT_AUCTION_BID: 'star_gift_auction_bid',
  STAR_GIFT_PREPAID_UPGRADE: 'star_gift_prepaid_upgrade',
  STAR_GIFT_RESALE: 'star_gift_resale',
  STAR_GIFT_TRANSFER: 'star_gift_transfer',
  STAR_GIFT_UPGRADE: 'star_gift_upgrade',
  STARS: 'stars'
});

export const StorePaymentKind = Object.freeze({
  PREMIUM_GIFT_CODE: 'premium_gift_code',
  PREMIUM_GIVEAWAY: 'premium_giveaway',
  STARS_GIFT: 'stars_gift',
  STARS_GIVEAWAY: 'stars_giveaway',
  STARS_TOPUP: 'stars_topup'
});

export const PrivacyKeyKind = Object.freeze({
  STATUS_TIMESTAMP: 'status_timestamp',
  CHAT_INVITE: 'chat_invite',
  PHONE_CALL: 'phone_call',
  PHONE_P2P: 'phone_p2p',
  FORWARDS: 'forwards',
  PROFILE_PHOTO: 'profile_photo',
  PHONE_NUMBER: 'phone_number',
  ADDED_BY_PHONE: 'added_by_phone',
  VOICE_MESSAGES: 'voice_messages',
  ABOUT: 'about',
  BIRTHDAY: 'birthday',
  STAR_GIFTS_AUTO_SAVE: 'star_gifts_auto_save',
  NO_PAID_MESSAGES: 'no_paid_messages',
  SAVED_MUSIC: 'saved_music'
});

export const PrivacyRuleInputKind = Object.freeze({
  ALLOW_ALL: 'allow_all',
  ALLOW_CONTACTS: 'allow_contacts',
  ALLOW_CLOSE_FRIENDS: 'allow_close_friends',
  ALLOW_USERS: 'allow_users',
  ALLOW_CHAT_PARTICIPANTS: 'allow_chat_participants',
  ALLOW_BOTS: 'allow_bots',
  DISALLOW_ALL: 'disallow_all',
  DISALLOW_USERS: 'disallow_users',
  DISALLOW_CHAT_PARTICIPANTS: 'disallow_chat_participants',
  DISALLOW_BOTS: 'disallow_bots'
});

export const InputMediaKind = Object.freeze({
  DOCUMENT: 'document',
  STORY: 'story',
  TODO: 'todo',
  WEB_PAGE: 'web_page'
});

export const ReplyTargetKind = Object.freeze({
  MESSAGE: 'message',
  EPHEMERAL_MESSAGE: 'ephemeral_message',
  STORY: 'story'
});

export const GroupCallRefKind = Object.freeze({
  CALL: 'call',
  INVITE_MESSAGE: 'invite_message',
  SLUG: 'slug',
  STREAM: 'stream'
});

export const CollectibleKind = Object.freeze({
  USERNAME: 'username',
  PHONE: 'phone'
});

export const WebFileKind = Object.freeze({
  URL: 'url',
  GEO_POINT: 'geo_point'
});

export const NotifyScopeKind = Object.freeze({
  USERS: 'users',
  CHATS: 'chats',
  BROADCASTS: 'broadcasts'
});

export const StickerSetRefKind = Object.freeze({
  ID: 'id',
  EMOJI_DEFAULT_STATUSES: 'emoji_default_statuses',
  TON_GIFTS: 'ton_gifts'
});

export const PaymentCredentialsKind = Object.freeze({
  NEW: 'new',
  SAVED: 'saved'
});

export const PeerFromMessageKind = Object.freeze({
  USER: 'user',
  CHANNEL: 'channel'
});

export const ParticipantsFilterKind = Object.freeze({
  ADMINS: 'admins',
  RECENT: 'recent',
  SEARCH: 'search',
  KICKED: 'kicked',
  BANNED: 'banned',
  BOTS: 'bots',
  MENTIONS: 'mentions',
  CONTACTS: 'contacts'
});

export const INPUT_BUILDERS = Object.freeze([
  'searchFilter',
  'invoice',
  'storePayment',
  'paymentCredentials',
  'privacyKey',
  'privacyRule',
  'media',
  'replyTarget',
  'groupCallRef',
  'geoPoint',
  'collectible',
  'webFileLocation',
  'notifyScope',
  'notifySettings',
  'stickerSetRef',
  'emojiStatusCollectible',
  'peerFromMessage',
  'emptyPeer',
  'paymentRequestedInfo',
  'currencyAmount',
  'participantsFilter',
  'reaction',
  'reactionCount',
  'textWithEntities',
  'document',
  'chatBannedRights',
  'emojiStatus',
  'todoItem',
  'typingAction',
  'draft',
  'globalPrivacySettings',
  'birthday',
  'emailVerificationCode',
  'emailVerifyPurpose',
  'passkeyCredential',
  'profileTab',
  'searchCounter',
  'dialogPlaceholder',
  'webPagePreview',
  'chatAdminRights',
  'dialogFilter',
  'businessBotRecipients',
  'stickerSetBySet',
  'searchFilterFromName'
]);
