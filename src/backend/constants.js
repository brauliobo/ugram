export const NULL_PEER_ID = 0;
export const MUTE_UNTIL = 0x7FFFFFFF;
export const BANNED_RIGHTS_UNTIL_FOREVER = 0x7FFFFFFF;
export const BOT_START_PARAM = '';
export const MAX_FILE_SAVE_SIZE = 20 * 1024 * 1024;
export const THUMB_TYPE_FULL = '';
export const TOPIC_COLORS = [0x6FB9F0, 0xFFD67E, 0xCB86DB, 0x8EEE98, 0xFF93B2, 0xFB6F5F];
export const ATTACH_MENU_BOT_ICON_NAME = 'default_static';
export const MESSAGES_ALBUM_MAX_SIZE = 10;
export const MESSAGE_ID_OFFSET = 0x100000000;
export const EPHEMERAL_MESSAGE_ID_OFFSET = MESSAGE_ID_OFFSET * 2;
export const EPHEMERAL_MESSAGE_ID_LIMIT = MESSAGE_ID_OFFSET * 3;
export const GENERAL_TOPIC_ID = MESSAGE_ID_OFFSET + 1;
export const CAN_HIDE_TOPIC = false;
export const SEND_WHEN_ONLINE_TIMESTAMP = 0x7FFFFFFE;
export const SERVER_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/bmp', 'image/gif']);
export const SEND_PAID_WITH_STARS_DELAY = 5e3;
export const SEND_PAID_REACTION_ANONYMOUS_PEER_ID = -1;
export const SUGGESTED_POST_WAIT_FOR_REWARD_HOURS = 24;
export const SUGGESTED_POST_DEFAULT_STARS_COMMISSION = 850;
export const PEER_FULL_TTL = 3 * 60e3;
export const FOLDER_ID_ALL = 0;
export const FOLDER_ID_ARCHIVE = 1;
export const REAL_FOLDERS = new Set([FOLDER_ID_ALL, FOLDER_ID_ARCHIVE]);
export const START_LOCAL_ID = Math.max(...Array.from(REAL_FOLDERS)) + 1;

export const DEFAULT_SESSION_AVAILABILITY = Object.freeze({
  affiliateSetup:        false,
  affiliateJoin:         false,
  ageVerification:       false,
  autoArchive:           false,
  autoTranslate:         false,
  manualTranslate:       false,
  passkeys:              false,
  premiumGiftAttachMenu: false,
  premiumPurchase:       true,
  primaryEditedDate:     false
});

export const DEFAULT_SESSION_LIMITS = Object.freeze({
  aiToneExamples:               3,
  aiTonePromptLength:           1024,
  aiToneTitleLength:            12,
  aiTonesSaved:                 5,
  albumSize:                    MESSAGES_ALBUM_MAX_SIZE,
  antiSpamMinGroupSize:         0,
  bioLength:                    70,
  boostsPerGift:                1,
  captionLength:                1024,
  chatlistUpdatePeriod:         3600,
  chatsPerFolder:               100,
  checklistItemLength:          255,
  checklistItems:               10,
  favoriteStickers:             5,
  fileSize:                     4000 * 512 * 1024,
  folderInviteLinks:            3,
  folders:                      10,
  giftConversionPeriod:         90 * 86400,
  giftResaleStarsCommission:    0.85,
  giftResaleStarsMax:           0,
  giftResaleStarsMin:           0,
  giftResaleTonCommission:      0.9,
  giftResaleTonMax:             0,
  giftResaleTonMin:             0,
  giveawayBoostsPerPremium:     1,
  giveawayCountries:            10,
  giveawayPeers:                10,
  giveawayPeriod:               604800,
  groupEmojiPackLevel:          0,
  hiddenMembersMinGroupSize:    0,
  joinedChannels:               500,
  joinedSharedFolders:          2,
  messageLength:                4096,
  noForwardsRequestPeriod:      86400,
  paidMessageCommission:        0.85,
  paidPostStars:                10000,
  paidReactionStars:            2500,
  passkeys:                     0,
  photoMimeTypes:               Object.freeze([...SERVER_IMAGE_MIME_TYPES]),
  pinnedDialogs:                5,
  pinnedDialogsInFolder:        100,
  pinnedSavedDialogs:           5,
  pinnedTopics:                 5,
  pollAnswerDeletePeriod:       300,
  pollAnswers:                  12,
  pollClosePeriod:              2628000,
  pollCountries:                12,
  publicLinks:                  10,
  quoteLength:                  1024,
  reactionsPerMessage:          1,
  ringtoneDuration:             5,
  ringtoneSize:                 300 * 1024,
  ringtonesSaved:               100,
  savedGifs:                    200,
  similarChannels:              10,
  starsUsdSellRate:             0,
  starsUsdWithdrawRate:         0,
  storiesStealthFuturePeriod:   1500,
  storiesStealthPastPeriod:     300,
  subscriptionStars:            2500,
  suggestedPostRewardHours:     SUGGESTED_POST_WAIT_FOR_REWARD_HOURS,
  suggestedPostStarsCommission: SUGGESTED_POST_DEFAULT_STARS_COMMISSION / 1000,
  suggestedPostStarsMax:        100000,
  suggestedPostStarsMin:        5,
  supergroupSize:               200000,
  tonUsdRate:                   0,
  topicColors:                  TOPIC_COLORS
});
export const TEST_NO_STORIES = false;
export const TEST_NO_SAVED = false;
export const TEST_NO_STREAMING = false;

/**
 * Provider-specific constant keys exposed to UI code through `backend.constants`,
 * mapped to the feature that requires each key. Core-only providers need none of them.
 */
export const BACKEND_PROVIDER_CONSTANT_FEATURES = Object.freeze({
  cryptoCurrency: 'payments',
  hiddenForwardPeerId: 'telegram.specialPeers',
  repliesHiddenChannelId: 'telegram.specialPeers',
  repliesPeerId: 'telegram.specialPeers',
  servicePeerId: 'telegram.specialPeers',
  verificationCodesPeerId: 'telegram.specialPeers',
  virtualCurrency: 'payments',
  webLinkPrefixes: 'telegram.specialPeers'
});

export const BACKEND_PROVIDER_CONSTANT_KEYS = Object.freeze(
  Object.keys(BACKEND_PROVIDER_CONSTANT_FEATURES)
);
