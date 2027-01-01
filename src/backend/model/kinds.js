export const TopPeerCategory = Object.freeze({
  APPS: 'apps',
  PEOPLE: 'people'
});

export const PeerActionKind = Object.freeze({
  UNARCHIVE: 'unarchive',
  SHARE_PHONE: 'sharePhone',
  ADD_CONTACT: 'addContact',
  BLOCK: 'block',
  REPORT_SPAM: 'reportSpam'
});

export const PeerKind = Object.freeze({
  USER: 'user',
  GROUP: 'group',
  CHANNEL: 'channel',
  COMMUNITY: 'community',
  EMPTY: 'empty'
});

export const PeerRefKind = Object.freeze({
  USER: 'user',
  CHAT: 'chat',
  CHANNEL: 'channel',
  EMPTY: 'empty'
});

export const SpecialPeerKind = Object.freeze({
  REPLIES: 'replies',
  SERVICE: 'service',
  VERIFICATION_CODES: 'verificationCodes',
  HIDDEN_AUTHOR: 'hiddenAuthor',
  HIDDEN_REPLIES: 'hiddenReplies'
});

export const PeerFullKind = Object.freeze({
  USER: 'user',
  CHAT: 'chat',
  CHANNEL: 'channel',
  COMMUNITY: 'community',
  EMPTY: 'empty'
});

export const PeerStatusKind = Object.freeze({
  ONLINE: 'online',
  OFFLINE: 'offline',
  RECENTLY: 'recently',
  LAST_WEEK: 'last_week',
  LAST_MONTH: 'last_month',
  EMPTY: 'empty'
});

export const EmojiStatusKind = Object.freeze({
  REGULAR: 'regular',
  COLLECTIBLE: 'collectible',
  EMPTY: 'empty',
  UNKNOWN: 'unknown'
});

export const EmojiGroupKind = Object.freeze({
  REGULAR: 'regular',
  PREMIUM: 'premium',
  GREETING: 'greeting',
  UNKNOWN: 'unknown'
});

export const BusinessScheduleKind = Object.freeze({
  ALWAYS: 'always',
  CUSTOM: 'custom',
  OUTSIDE_WORK_HOURS: 'outside_work_hours',
  UNKNOWN: 'unknown'
});

export const MessageKind = Object.freeze({
  REGULAR: 'regular',
  SERVICE: 'service',
  EMPTY: 'empty'
});

export const MessageActionKind = Object.freeze({
  CHAT_CREATE: 'chat_create',
  CHAT_EDIT_TITLE: 'chat_edit_title',
  CHAT_EDIT_PHOTO: 'chat_edit_photo',
  CHAT_EDIT_VIDEO: 'chat_edit_video',
  CHAT_DELETE_PHOTO: 'chat_delete_photo',
  CHAT_ADD_USER: 'chat_add_user',
  CHAT_ADD_USERS: 'chat_add_users',
  CHAT_DELETE_USER: 'chat_delete_user',
  CHAT_JOINED: 'chat_joined',
  CHAT_JOINED_BY_LINK: 'chat_joined_by_link',
  CHAT_JOINED_BY_REQUEST: 'chat_joined_by_request',
  CHAT_LEAVE: 'chat_leave',
  CHAT_RETURN: 'chat_return',
  CHAT_MIGRATE_TO: 'chat_migrate_to',
  CHANNEL_CREATE: 'channel_create',
  CHANNEL_EDIT_TITLE: 'channel_edit_title',
  CHANNEL_EDIT_PHOTO: 'channel_edit_photo',
  CHANNEL_EDIT_VIDEO: 'channel_edit_video',
  CHANNEL_DELETE_PHOTO: 'channel_delete_photo',
  CHANNEL_JOINED: 'channel_joined',
  CHANNEL_MIGRATE_FROM: 'channel_migrate_from',
  CHANGE_COMMUNITY: 'change_community',
  CHANGE_CREATOR: 'change_creator',
  NEW_CREATOR_PENDING: 'new_creator_pending',
  PIN_MESSAGE: 'pin_message',
  PHONE_CALL: 'phone_call',
  GROUP_CALL: 'group_call',
  GROUP_CALL_SCHEDULED: 'group_call_scheduled',
  INVITE_TO_GROUP_CALL: 'invite_to_group_call',
  CONFERENCE_CALL: 'conference_call',
  CONTACT_SIGN_UP: 'contact_sign_up',
  CUSTOM_ACTION: 'custom_action',
  GAME_SCORE: 'game_score',
  PAYMENT_SENT: 'payment_sent',
  PAYMENT_REFUNDED: 'payment_refunded',
  PAID_MESSAGES_PRICE: 'paid_messages_price',
  PAID_MESSAGES_REFUNDED: 'paid_messages_refunded',
  BOT_ALLOWED: 'bot_allowed',
  MANAGED_BOT_CREATED: 'managed_bot_created',
  WEB_VIEW_DATA_SENT: 'web_view_data_sent',
  SET_MESSAGES_TTL: 'set_messages_ttl',
  SET_CHAT_THEME: 'set_chat_theme',
  SET_CHAT_WALLPAPER: 'set_chat_wallpaper',
  TOPIC_CREATE: 'topic_create',
  TOPIC_EDIT: 'topic_edit',
  GIFT_PREMIUM: 'gift_premium',
  GIFT_CODE: 'gift_code',
  GIFT_STARS: 'gift_stars',
  GIFT_TON: 'gift_ton',
  STAR_GIFT: 'star_gift',
  STAR_GIFT_UNIQUE: 'star_gift_unique',
  STAR_GIFT_PURCHASE_OFFER: 'star_gift_purchase_offer',
  STAR_GIFT_PURCHASE_OFFER_DECLINED: 'star_gift_purchase_offer_declined',
  GIVEAWAY_LAUNCH: 'giveaway_launch',
  GIVEAWAY_RESULTS: 'giveaway_results',
  PRIZE_STARS: 'prize_stars',
  BOOST_APPLY: 'boost_apply',
  REQUESTED_PEER: 'requested_peer',
  SUGGEST_PROFILE_PHOTO: 'suggest_profile_photo',
  SUGGEST_BIRTHDAY: 'suggest_birthday',
  SUGGESTED_POST_APPROVAL: 'suggested_post_approval',
  SUGGESTED_POST_SUCCESS: 'suggested_post_success',
  SUGGESTED_POST_REFUND: 'suggested_post_refund',
  NO_FORWARDS_REQUEST: 'no_forwards_request',
  NO_FORWARDS_TOGGLE: 'no_forwards_toggle',
  TODO_COMPLETIONS: 'todo_completions',
  TODO_APPEND_TASKS: 'todo_append_tasks',
  POLL_APPEND_ANSWER: 'poll_append_answer',
  POLL_DELETE_ANSWER: 'poll_delete_answer',
  HISTORY_CLEAR: 'history_clear',
  DISCUSSION_STARTED: 'discussion_started',
  UNKNOWN: 'unknown'
});

export const ReplyHeaderKind = Object.freeze({
  MESSAGE: 'message',
  STORY: 'story',
  NONE: 'none'
});

export const TypingActionKind = Object.freeze({
  TYPING: 'typing',
  RECORD_AUDIO: 'record_audio',
  RECORD_VIDEO: 'record_video',
  RECORD_ROUND: 'record_round',
  UPLOAD_PHOTO: 'upload_photo',
  UPLOAD_VIDEO: 'upload_video',
  UPLOAD_AUDIO: 'upload_audio',
  UPLOAD_DOCUMENT: 'upload_document',
  UPLOAD_ROUND: 'upload_round',
  CHOOSE_STICKER: 'choose_sticker',
  EMOJI_INTERACTION: 'emoji_interaction',
  EMOJI_INTERACTION_SEEN: 'emoji_interaction_seen',
  GAME_PLAY: 'game_play',
  GEO: 'geo',
  CHOOSE_CONTACT: 'choose_contact',
  SPEAKING: 'speaking',
  HISTORY_IMPORT: 'history_import',
  CANCEL: 'cancel',
  UNKNOWN: 'unknown'
});

export const MediaKind = Object.freeze({
  PHOTO: 'photo',
  PHOTO_EXTERNAL: 'photo_external',
  DOCUMENT: 'document',
  DOCUMENT_EXTERNAL: 'document_external',
  WEB_PAGE: 'web_page',
  POLL: 'poll',
  CONTACT: 'contact',
  GEO: 'geo',
  GEO_LIVE: 'geo_live',
  VENUE: 'venue',
  GAME: 'game',
  INVOICE: 'invoice',
  DICE: 'dice',
  STORY: 'story',
  GIVEAWAY: 'giveaway',
  GIVEAWAY_RESULTS: 'giveaway_results',
  PAID_MEDIA: 'paid_media',
  TODO: 'todo',
  CALL: 'call',
  EMPTY: 'empty',
  UNKNOWN: 'unknown',
  UNSUPPORTED: 'unsupported'
});

export const DocumentKind = Object.freeze({
  STICKER: 'sticker',
  ANIMATED: 'animated',
  VIDEO: 'video',
  ROUND_VIDEO: 'round_video',
  VOICE: 'voice',
  AUDIO: 'audio',
  CUSTOM_EMOJI: 'custom_emoji',
  FILE: 'file',
  EMPTY: 'empty'
});

export const WebPageKind = Object.freeze({
  LOADED: 'loaded',
  EMPTY: 'empty',
  PENDING: 'pending',
  NOT_MODIFIED: 'not_modified'
});

export const WebPageAttributeKind = Object.freeze({
  STICKER_SET: 'sticker_set',
  STORY: 'story',
  GIFT_COLLECTION: 'gift_collection',
  UNIQUE_GIFT: 'unique_gift',
  UNKNOWN: 'unknown'
});

export const PhotoSizeKind = Object.freeze({
  SIZE: 'size',
  PROGRESSIVE: 'progressive',
  STRIPPED: 'stripped',
  PATH: 'path',
  VIDEO: 'video',
  EMPTY: 'empty',
  UNKNOWN: 'unknown'
});

export const FileLocationKind = Object.freeze({
  DOCUMENT: 'document',
  PHOTO: 'photo',
  PEER_PHOTO: 'peer_photo',
  STICKER_SET_THUMB: 'sticker_set_thumb',
  WEB_FILE: 'web_file',
  WEB_GEO_POINT: 'web_geo_point',
  GENERIC: 'generic',
  UNKNOWN: 'unknown'
});

export const ExtendedMediaKind = Object.freeze({
  PREVIEW: 'preview',
  FULL: 'full',
  NONE: 'none'
});

export const DialogKind = Object.freeze({
  DIALOG: 'dialog',
  FORUM_TOPIC: 'forum_topic',
  FORUM_TOPIC_DELETED: 'forum_topic_deleted',
  SAVED_DIALOG: 'saved_dialog',
  MONOFORUM_DIALOG: 'monoforum_dialog',
  EMPTY: 'empty',
  UNKNOWN: 'unknown'
});

export const FolderKind = Object.freeze({
  REGULAR: 'regular',
  CHATLIST: 'chatlist',
  DEFAULT: 'default',
  EMPTY: 'empty'
});

export const EntityKind = Object.freeze({
  BOLD: 'bold',
  ITALIC: 'italic',
  UNDERLINE: 'underline',
  STRIKE: 'strike',
  CODE: 'code',
  PRE: 'pre',
  TEXT_URL: 'text_url',
  URL: 'url',
  MENTION: 'mention',
  MENTION_NAME: 'mention_name',
  HASHTAG: 'hashtag',
  CASHTAG: 'cashtag',
  BOT_COMMAND: 'bot_command',
  EMAIL: 'email',
  PHONE: 'phone',
  SPOILER: 'spoiler',
  BLOCKQUOTE: 'blockquote',
  CUSTOM_EMOJI: 'custom_emoji',
  EMOJI: 'emoji',
  FORMATTED_DATE: 'formatted_date',
  TIMESTAMP: 'timestamp',
  HIGHLIGHT: 'highlight',
  ANCHOR: 'anchor',
  CARET: 'caret',
  LINEBREAK: 'linebreak',
  SUBSCRIPT: 'subscript',
  SUPERSCRIPT: 'superscript',
  DIFF_INSERT: 'diff_insert',
  DIFF_DELETE: 'diff_delete',
  DIFF_REPLACE: 'diff_replace',
  BANK_CARD: 'bank_card',
  IMAGE: 'image',
  UNKNOWN: 'unknown'
});

export const RichBlockKind = Object.freeze({
  TITLE: 'title',
  SUBTITLE: 'subtitle',
  AUTHOR_DATE: 'author_date',
  HEADER: 'header',
  SUBHEADER: 'subheader',
  KICKER: 'kicker',
  HEADING_1: 'heading_1',
  HEADING_2: 'heading_2',
  HEADING_3: 'heading_3',
  HEADING_4: 'heading_4',
  HEADING_5: 'heading_5',
  HEADING_6: 'heading_6',
  PARAGRAPH: 'paragraph',
  PREFORMATTED: 'preformatted',
  FOOTER: 'footer',
  DIVIDER: 'divider',
  ANCHOR: 'anchor',
  LIST: 'list',
  ORDERED_LIST: 'ordered_list',
  BLOCKQUOTE: 'blockquote',
  BLOCKQUOTE_BLOCKS: 'blockquote_blocks',
  PULLQUOTE: 'pullquote',
  PHOTO: 'photo',
  VIDEO: 'video',
  AUDIO: 'audio',
  COVER: 'cover',
  EMBED: 'embed',
  EMBED_POST: 'embed_post',
  COLLAGE: 'collage',
  SLIDESHOW: 'slideshow',
  CHANNEL: 'channel',
  RELATED_ARTICLES: 'related_articles',
  MAP: 'map',
  TABLE: 'table',
  DETAILS: 'details',
  MATH: 'math',
  THINKING: 'thinking',
  UNSUPPORTED: 'unsupported',
  UNKNOWN: 'unknown'
});

export const RichTextKind = Object.freeze({
  EMPTY: 'empty',
  PLAIN: 'plain',
  BOLD: 'bold',
  ITALIC: 'italic',
  UNDERLINE: 'underline',
  STRIKE: 'strike',
  FIXED: 'fixed',
  URL: 'url',
  EMAIL: 'email',
  CONCAT: 'concat',
  SUBSCRIPT: 'subscript',
  SUPERSCRIPT: 'superscript',
  MARKED: 'marked',
  PHONE: 'phone',
  IMAGE: 'image',
  ANCHOR: 'anchor',
  SPOILER: 'spoiler',
  CUSTOM_EMOJI: 'custom_emoji',
  MATH: 'math',
  DIFF: 'diff',
  DATE: 'date',
  MENTION: 'mention',
  MENTION_NAME: 'mention_name',
  HASHTAG: 'hashtag',
  CASHTAG: 'cashtag',
  BOT_COMMAND: 'bot_command',
  BANK_CARD: 'bank_card',
  AUTO_URL: 'auto_url',
  AUTO_EMAIL: 'auto_email',
  AUTO_PHONE: 'auto_phone',
  UNKNOWN: 'unknown'
});

export const RichListItemKind = Object.freeze({
  TEXT: 'text',
  BLOCKS: 'blocks',
  ORDERED_TEXT: 'ordered_text',
  ORDERED_BLOCKS: 'ordered_blocks',
  UNKNOWN: 'unknown'
});

export const ReactionKind = Object.freeze({
  EMOJI: 'emoji',
  CUSTOM_EMOJI: 'custom_emoji',
  PAID: 'paid',
  EMPTY: 'empty'
});

export const ChatReactionsKind = Object.freeze({
  ALL: 'all',
  SOME: 'some',
  NONE: 'none',
  UNKNOWN: 'unknown'
});

export const PaidReactionPrivacyKind = Object.freeze({
  DEFAULT: 'default',
  ANONYMOUS: 'anonymous',
  PEER: 'peer',
  UNKNOWN: 'unknown'
});

export const ParticipantRole = Object.freeze({
  CREATOR: 'creator',
  ADMIN: 'admin',
  MEMBER: 'member',
  BANNED: 'banned',
  LEFT: 'left',
  EMPTY: 'empty'
});

export const AdminLogActionKind = Object.freeze({
  CHANGE_ABOUT: 'change_about',
  CHANGE_HISTORY_TTL: 'change_history_ttl',
  CHANGE_USERNAME: 'change_username',
  CHANGE_TITLE: 'change_title',
  CHANGE_PHOTO: 'change_photo',
  CHANGE_STICKER_SET: 'change_sticker_set',
  CHANGE_LINKED_CHAT: 'change_linked_chat',
  CHANGE_LOCATION: 'change_location',
  CHANGE_AVAILABLE_REACTIONS: 'change_available_reactions',
  CHANGE_USERNAMES: 'change_usernames',
  CHANGE_PEER_COLOR: 'change_peer_color',
  CHANGE_PROFILE_PEER_COLOR: 'change_profile_peer_color',
  CHANGE_WALLPAPER: 'change_wallpaper',
  CHANGE_EMOJI_STATUS: 'change_emoji_status',
  CHANGE_EMOJI_STICKER_SET: 'change_emoji_sticker_set',
  CREATE_TOPIC: 'create_topic',
  DELETE_TOPIC: 'delete_topic',
  EDIT_TOPIC: 'edit_topic',
  PIN_TOPIC: 'pin_topic',
  DEFAULT_BANNED_RIGHTS: 'default_banned_rights',
  DELETE_MESSAGE: 'delete_message',
  EDIT_MESSAGE: 'edit_message',
  SEND_MESSAGE: 'send_message',
  STOP_POLL: 'stop_poll',
  START_GROUP_CALL: 'start_group_call',
  DISCARD_GROUP_CALL: 'discard_group_call',
  EXPORTED_INVITE_DELETE: 'exported_invite_delete',
  EXPORTED_INVITE_REVOKE: 'exported_invite_revoke',
  EXPORTED_INVITE_EDIT: 'exported_invite_edit',
  PARTICIPANT_JOIN: 'participant_join',
  PARTICIPANT_LEAVE: 'participant_leave',
  PARTICIPANT_JOIN_BY_INVITE: 'participant_join_by_invite',
  PARTICIPANT_SUB_EXTEND: 'participant_sub_extend',
  PARTICIPANT_EDIT_RANK: 'participant_edit_rank',
  PARTICIPANT_INVITE: 'participant_invite',
  PARTICIPANT_JOIN_BY_REQUEST: 'participant_join_by_request',
  PARTICIPANT_MUTE: 'participant_mute',
  PARTICIPANT_UNMUTE: 'participant_unmute',
  PARTICIPANT_TOGGLE_ADMIN: 'participant_toggle_admin',
  PARTICIPANT_TOGGLE_BAN: 'participant_toggle_ban',
  PARTICIPANT_VOLUME: 'participant_volume',
  TOGGLE_INVITES: 'toggle_invites',
  TOGGLE_SIGNATURES: 'toggle_signatures',
  TOGGLE_PRE_HISTORY_HIDDEN: 'toggle_pre_history_hidden',
  TOGGLE_GROUP_CALL_SETTING: 'toggle_group_call_setting',
  TOGGLE_NO_FORWARDS: 'toggle_no_forwards',
  TOGGLE_FORUM: 'toggle_forum',
  TOGGLE_ANTI_SPAM: 'toggle_anti_spam',
  TOGGLE_SIGNATURE_PROFILES: 'toggle_signature_profiles',
  TOGGLE_AUTOTRANSLATION: 'toggle_autotranslation',
  TOGGLE_SLOW_MODE: 'toggle_slow_mode',
  UPDATE_PINNED: 'update_pinned',
  UNKNOWN: 'unknown'
});

export const AttachMenuPeerKind = Object.freeze({
  SAME_BOT_PM: 'same_bot_pm',
  BOT_PM: 'bot_pm',
  PM: 'pm',
  CHAT: 'chat',
  BROADCAST: 'broadcast',
  UNKNOWN: 'unknown'
});

export const InlineQueryPeerKind = Object.freeze({
  SAME_BOT_PM: 'same_bot_pm',
  PM: 'pm',
  BOT_PM: 'bot_pm',
  CHAT: 'chat',
  MEGAGROUP: 'megagroup',
  BROADCAST: 'broadcast',
  UNKNOWN: 'unknown'
});

export const PrivacyRuleKind = Object.freeze({
  ALLOW_ALL: 'allow_all',
  ALLOW_CONTACTS: 'allow_contacts',
  ALLOW_CLOSE_FRIENDS: 'allow_close_friends',
  ALLOW_USERS: 'allow_users',
  ALLOW_CHAT_PARTICIPANTS: 'allow_chat_participants',
  ALLOW_BOTS: 'allow_bots',
  DISALLOW_ALL: 'disallow_all',
  DISALLOW_USERS: 'disallow_users',
  DISALLOW_CHAT_PARTICIPANTS: 'disallow_chat_participants',
  DISALLOW_BOTS: 'disallow_bots',
  UNKNOWN: 'unknown'
});

export const ContactRequirementKind = Object.freeze({
  NONE: 'none',
  PREMIUM: 'premium',
  PAID_MESSAGES: 'paid_messages'
});

export const StoryKind = Object.freeze({
  ITEM: 'item',
  DELETED: 'deleted',
  SKIPPED: 'skipped',
  EMPTY: 'empty'
});

export const StoryRight = Object.freeze({
  SEND: 'send',
  EDIT: 'edit',
  DELETE: 'delete',
  PIN: 'pin',
  ARCHIVE: 'archive'
});

export const GiftKind = Object.freeze({
  REGULAR: 'regular',
  UNIQUE: 'unique',
  EMPTY: 'empty'
});

export const CurrencyAmountKind = Object.freeze({
  STARS: 'stars',
  TON: 'ton',
  UNKNOWN: 'unknown'
});

export const PaymentFormKind = Object.freeze({
  REGULAR: 'regular',
  STARS: 'stars',
  STAR_GIFT: 'star_gift',
  UNKNOWN: 'unknown'
});

export const PaymentReceiptKind = Object.freeze({
  REGULAR: 'regular',
  STARS: 'stars',
  UNKNOWN: 'unknown'
});

export const PaymentResultKind = Object.freeze({
  COMPLETED: 'completed',
  VERIFICATION_NEEDED: 'verification_needed',
  UNKNOWN: 'unknown'
});

export const TransactionPeerKind = Object.freeze({
  FRAGMENT: 'fragment',
  PREMIUM_BOT: 'premium_bot',
  APP_STORE: 'app_store',
  PLAY_MARKET: 'play_market',
  PEER: 'peer',
  ADS: 'ads',
  API: 'api',
  UNKNOWN: 'unknown'
});

export const CallKind = Object.freeze({
  REQUESTED: 'requested',
  WAITING: 'waiting',
  ACCEPTED: 'accepted',
  ACTIVE: 'active',
  DISCARDED: 'discarded',
  EMPTY: 'empty'
});

export const CallDiscardReason = Object.freeze({
  BUSY: 'busy',
  HANGUP: 'hangup',
  MISSED: 'missed',
  DISCONNECT: 'disconnect',
  MIGRATE_CONFERENCE: 'migrate_conference',
  UNKNOWN: 'unknown'
});

export const GroupCallKind = Object.freeze({
  ACTIVE: 'active',
  DISCARDED: 'discarded',
  EMPTY: 'empty'
});

export const KeyboardMarkupKind = Object.freeze({
  INLINE: 'inline',
  REPLY: 'reply',
  FORCE_REPLY: 'force_reply',
  HIDE: 'hide',
  NONE: 'none'
});

export const KeyboardButtonKind = Object.freeze({
  CALLBACK: 'callback',
  URL: 'url',
  URL_AUTH: 'url_auth',
  SWITCH_INLINE: 'switch_inline',
  GAME: 'game',
  BUY: 'buy',
  WEB_VIEW: 'web_view',
  SIMPLE_WEB_VIEW: 'simple_web_view',
  REQUEST_PHONE: 'request_phone',
  REQUEST_PEER: 'request_peer',
  COPY: 'copy',
  TEXT: 'text',
  UNKNOWN: 'unknown'
});

export const RequestPeerKind = Object.freeze({
  USER: 'user',
  GROUP: 'group',
  BROADCAST: 'broadcast',
  CREATE_BOT: 'create_bot',
  UNKNOWN: 'unknown'
});

export const InlineResultKind = Object.freeze({
  ARTICLE: 'article',
  MEDIA: 'media',
  UNKNOWN: 'unknown'
});

export const AuthStateKind = Object.freeze({
  SIGN_IN: 'sign_in',
  SIGN_QR: 'sign_qr',
  SIGN_IMPORT: 'sign_import',
  AUTH_CODE: 'auth_code',
  PASSWORD: 'password',
  SIGN_UP: 'sign_up',
  SIGNED_IN: 'signed_in',
  UNKNOWN: 'unknown'
});

export const AuthResultKind = Object.freeze({
  AUTHORIZED: 'authorized',
  SIGN_UP_REQUIRED: 'sign_up_required',
  UNKNOWN: 'unknown'
});

export const LoginTokenKind = Object.freeze({
  TOKEN: 'token',
  MIGRATE: 'migrate',
  SUCCESS: 'success',
  UNKNOWN: 'unknown'
});

export const SentCodeKind = Object.freeze({
  SENT: 'sent',
  SUCCESS: 'success',
  UNKNOWN: 'unknown'
});

export const SentCodeDeliveryKind = Object.freeze({
  APP: 'app',
  SMS: 'sms',
  CALL: 'call',
  FLASH_CALL: 'flash_call',
  MISSED_CALL: 'missed_call',
  FRAGMENT_SMS: 'fragment_sms',
  FIREBASE_SMS: 'firebase_sms',
  EMAIL_CODE: 'email_code',
  SMS_WORD: 'sms_word',
  SMS_PHRASE: 'sms_phrase',
  UNKNOWN: 'unknown'
});

export const ResetPasswordResultKind = Object.freeze({
  OK: 'ok',
  REQUESTED_WAIT: 'requested_wait',
  FAILED_WAIT: 'failed_wait',
  UNKNOWN: 'unknown'
});

export const NotificationSoundKind = Object.freeze({
  DEFAULT: 'default',
  NONE: 'none',
  RINGTONE: 'ringtone',
  LOCAL: 'local',
  UNKNOWN: 'unknown'
});

export const ChatInviteKind = Object.freeze({
  INVITE: 'invite',
  ALREADY: 'already',
  PEEK: 'peek',
  WEB_VIEW: 'web_view',
  UNKNOWN: 'unknown'
});

export const JoinChatBotResultKind = Object.freeze({
  APPROVED: 'approved',
  DECLINED: 'declined',
  WEB_VIEW: 'web_view',
  UNKNOWN: 'unknown'
});

export const WallpaperKind = Object.freeze({
  FILE: 'file',
  SOLID: 'solid',
  UNKNOWN: 'unknown'
});

export const BaseThemeKind = Object.freeze({
  CLASSIC: 'classic',
  DAY: 'day',
  NIGHT: 'night',
  TINTED: 'tinted',
  ARCTIC: 'arctic',
  UNKNOWN: 'unknown'
});

export const ChatThemeKind = Object.freeze({
  EMOJI: 'emoji',
  UNIQUE_GIFT: 'unique_gift',
  UNKNOWN: 'unknown'
});

export const StatsKind = Object.freeze({
  BROADCAST: 'broadcast',
  SUPERGROUP: 'supergroup',
  GRAPH: 'graph',
  GRAPH_ASYNC: 'graph_async',
  GRAPH_ERROR: 'graph_error',
  ABS_VALUE: 'abs_value',
  PERCENT_VALUE: 'percent_value',
  TOP_ADMIN: 'top_admin',
  TOP_POSTER: 'top_poster',
  INTERACTION_MESSAGE: 'interaction_message',
  INTERACTION_STORY: 'interaction_story',
  UNKNOWN: 'unknown'
});

export const ReportResultKind = Object.freeze({
  REPORTED: 'reported',
  ADD_COMMENT: 'add_comment',
  ADS_HIDDEN: 'ads_hidden',
  CHOOSE_OPTION: 'choose_option',
  UNKNOWN: 'unknown'
});

export const UrlAuthResultKind = Object.freeze({
  ACCEPTED: 'accepted',
  REQUEST: 'request',
  DEFAULT: 'default',
  UNKNOWN: 'unknown'
});

export const ProfileTabKind = Object.freeze({
  POSTS: 'posts',
  GIFTS: 'gifts',
  MEDIA: 'media',
  FILES: 'files',
  MUSIC: 'music',
  VOICE: 'voice',
  LINKS: 'links',
  GIFS: 'gifs',
  UNKNOWN: 'unknown'
});

export const ChatRight = Object.freeze({
  VIEW_MESSAGES: 'viewMessages',
  SEND_MESSAGES: 'sendMessages',
  SEND_TEXT: 'sendText',
  SEND_MEDIA: 'sendMedia',
  SEND_PHOTOS: 'sendPhotos',
  SEND_VIDEOS: 'sendVideos',
  SEND_ROUND_VIDEOS: 'sendRoundVideos',
  SEND_AUDIOS: 'sendAudios',
  SEND_VOICES: 'sendVoices',
  SEND_DOCUMENTS: 'sendDocuments',
  SEND_STICKERS: 'sendStickers',
  SEND_GIFS: 'sendGifs',
  SEND_GAMES: 'sendGames',
  SEND_INLINE: 'sendInline',
  EMBED_LINKS: 'embedLinks',
  SEND_POLLS: 'sendPolls',
  SEND_REACTIONS: 'sendReactions',
  CHANGE_INFO: 'changeInfo',
  INVITE_USERS: 'inviteUsers',
  PIN_MESSAGES: 'pinMessages',
  MANAGE_TOPICS: 'manageTopics',
  EDIT_RANK: 'editRank',
  MANAGE_LINKED_PEERS: 'manageLinkedPeers',
  POST_MESSAGES: 'postMessages',
  EDIT_MESSAGES: 'editMessages',
  DELETE_MESSAGES: 'deleteMessages',
  BAN_USERS: 'banUsers',
  ADD_ADMINS: 'addAdmins',
  ANONYMOUS: 'anonymous',
  MANAGE_CALL: 'manageCall',
  OTHER: 'other',
  POST_STORIES: 'postStories',
  EDIT_STORIES: 'editStories',
  DELETE_STORIES: 'deleteStories',
  MANAGE_DIRECT_MESSAGES: 'manageDirectMessages',
  MANAGE_RANKS: 'manageRanks',
  MANAGE_WELCOME_MESSAGES: 'manageWelcomeMessages',
  JUST_ADMIN: 'justAdmin',
  INVITE_LINKS: 'inviteLinks',
  CHANGE_PERMISSIONS: 'changePermissions',
  VIEW_PARTICIPANTS: 'viewParticipants',
  TOGGLE_FORUM: 'toggleForum',
  CHANGE_TYPE: 'changeType',
  DELETE_CHAT: 'deleteChat',
  CREATE_GIVEAWAY: 'createGiveaway'
});

export const SEND_CHAT_RIGHTS = new Set([
  ChatRight.SEND_MESSAGES,
  ChatRight.SEND_TEXT,
  ChatRight.SEND_MEDIA,
  ChatRight.SEND_PHOTOS,
  ChatRight.SEND_VIDEOS,
  ChatRight.SEND_ROUND_VIDEOS,
  ChatRight.SEND_AUDIOS,
  ChatRight.SEND_VOICES,
  ChatRight.SEND_DOCUMENTS,
  ChatRight.SEND_STICKERS,
  ChatRight.SEND_GIFS,
  ChatRight.SEND_GAMES,
  ChatRight.SEND_INLINE,
  ChatRight.EMBED_LINKS,
  ChatRight.SEND_POLLS
]);

export const BusinessBotRight = Object.freeze({
  REPLY: 'reply',
  READ_MESSAGES: 'readMessages',
  DELETE_SENT_MESSAGES: 'deleteSentMessages',
  DELETE_RECEIVED_MESSAGES: 'deleteReceivedMessages',
  EDIT_NAME: 'editName',
  EDIT_BIO: 'editBio',
  EDIT_PROFILE_PHOTO: 'editProfilePhoto',
  EDIT_USERNAME: 'editUsername',
  VIEW_GIFTS: 'viewGifts',
  SELL_GIFTS: 'sellGifts',
  CHANGE_GIFT_SETTINGS: 'changeGiftSettings',
  TRANSFER_AND_UPGRADE_GIFTS: 'transferAndUpgradeGifts',
  TRANSFER_STARS: 'transferStars',
  MANAGE_STORIES: 'manageStories'
});

export const ConnectionState = Object.freeze({
  CONNECTED: 'connected',
  CONNECTING: 'connecting',
  CLOSED: 'closed',
  TIMED_OUT: 'timed_out'
});

export const BackendErrorKind = Object.freeze({
  SESSION_TOO_NEW: 'sessionTooNew',
  INVALID_PASSWORD: 'invalidPassword',
  INVALID_CODE: 'invalidCode',
  CODE_EXPIRED: 'codeExpired',
  INVALID_EMAIL: 'invalidEmail',
  EMAIL_RESTRICTED: 'emailRestricted',
  OWNERSHIP_UNAVAILABLE: 'ownershipUnavailable',
  ADMIN_LIMIT: 'adminLimit',
  INVITE_PENDING: 'invitePending',
  MEMBER_LIMIT: 'memberLimit',
  INACCESSIBLE: 'inaccessible',
  INVITE_RESTRICTED: 'inviteRestricted',
  ADMIN_REQUIRED: 'adminRequired',
  SUMMARY_QUOTA: 'summaryQuota',
  READ_RECEIPTS_PRIVATE: 'readReceiptsPrivate',
  VOICE_RESTRICTED: 'voiceRestricted',
  OFFLINE: 'offline',
  COMMUNITY_LIMIT: 'communityLimit',
  UNCHANGED: 'unchanged',
  PIN_LIMIT: 'pinLimit',
  INSUFFICIENT_FUNDS: 'insufficientFunds',
  MEMBERSHIP_LIMIT: 'membershipLimit',
  CONTACT_NOT_FOUND: 'contactNotFound',
  DELETE_RESTRICTED: 'deleteRestricted',
  CHECKOUT_TIMEOUT: 'checkoutTimeout',
  PAYMENT_AUTH_EXPIRED: 'paymentAuthExpired',
  MESSAGE_REQUIRED: 'messageRequired',
  FOLDER_LIMIT: 'folderLimit',
  INVITE_LINK_LIMIT: 'inviteLinkLimit',
  BOOST_REQUIRED: 'boostRequired',
  CHECKOUT_EXPIRED: 'checkoutExpired',
  STORY_LIMIT: 'storyLimit',
  HANDLE_FOR_SALE: 'handleForSale',
  INVALID_HANDLE: 'invalidHandle',
  HANDLE_TAKEN: 'handleTaken',
  HANDLE_NOT_FOUND: 'handleNotFound',
  HANDLE_LIMIT: 'handleLimit',
  BOT_UNSUPPORTED: 'botUnsupported',
  FOLDER_UNSHAREABLE: 'folderUnshareable',
  REQUEST_EXPIRED: 'requestExpired',
  INVALID_INVOICE: 'invalidInvoice',
  INVITE_PERMISSION_REQUIRED: 'invitePermissionRequired',
  INVALID_PEER: 'invalidPeer',
  NOT_MEMBER: 'notMember',
  PREMIUM_REQUIRED: 'premiumRequired',
  GIFTED_PREMIUM_RESTRICTED: 'giftedPremiumRestricted',
  LINK_UNAVAILABLE: 'linkUnavailable',
  APP_UNAVAILABLE: 'appUnavailable',
  AUDIO_TOO_LONG: 'audioTooLong',
  AUDIO_TOO_LARGE: 'audioTooLarge',
  UNSUPPORTED_AUDIO: 'unsupportedAudio',
  SLOW_MODE: 'slowMode',
  RATE_LIMIT: 'rateLimit',
  UNKNOWN: 'unknown'
});
