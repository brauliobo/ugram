import {
  MESSAGES_ALBUM_MAX_SIZE,
  SERVER_IMAGE_MIME_TYPES,
  SUGGESTED_POST_DEFAULT_STARS_COMMISSION,
  SUGGESTED_POST_WAIT_FOR_REWARD_HOURS,
  TOPIC_COLORS
} from '@backend/constants';
import readAppConfigLimit from './readAppConfigLimit';

const FILE_PART_SIZE = 512 * 1024;

const APP_CONFIG_LIMIT_DEFAULTS = Object.freeze({
  aiTonesSaved: [5, 20],
  bioLength: [70, 140],
  captionLength: [1024, 4096],
  chatsPerFolder: [100, 200],
  favoriteStickers: [5, 10],
  folderInviteLinks: [3, 100],
  folders: [10, 30],
  joinedChannels: [500, 1000],
  joinedSharedFolders: [2, 20],
  pinnedDialogs: [5, 10],
  pinnedDialogsInFolder: [100, 200],
  pinnedSavedDialogs: [5, 100],
  pinnedTopics: [5, 5],
  publicLinks: [10, 20],
  reactionsPerMessage: [1, 3],
  savedGifs: [200, 400],
  similarChannels: [10, 100]
});

const APP_CONFIG_TYPE_FOR_LIMIT = Object.freeze({
  aiTonesSaved: 'aiTonesSaved',
  bioLength: 'bio',
  captionLength: 'caption',
  chatsPerFolder: 'folderPeers',
  favoriteStickers: 'favedStickers',
  folderInviteLinks: 'chatlistInvites',
  folders: 'folders',
  joinedChannels: 'channels',
  joinedSharedFolders: 'chatlistsJoined',
  pinnedDialogs: 'pin',
  pinnedDialogsInFolder: 'folderPin',
  pinnedSavedDialogs: 'savedPin',
  pinnedTopics: 'topicPin',
  publicLinks: 'links',
  reactionsPerMessage: 'reactions',
  savedGifs: 'gifs',
  similarChannels: 'recommendedChannels'
});

/** The limits of the `session.getLimits` contract, read from Telegram's two configs. */
export default function readLimits(appConfig = {}, config = {}, isPremium = false) {
  const read = (name) => readAppConfigLimit(appConfig, APP_CONFIG_TYPE_FOR_LIMIT[name], isPremium) ??
    APP_CONFIG_LIMIT_DEFAULTS[name][isPremium ? 1 : 0];
  const fileParts = readAppConfigLimit(appConfig, 'uploadFileParts', isPremium) ?? (isPremium ? 8000 : 4000);
  const suggestedPostCommission = appConfig.stars_suggested_post_commission_permille ?? SUGGESTED_POST_DEFAULT_STARS_COMMISSION;
  const paidMessageCommission = appConfig.stars_paid_message_commission_permille ?? 850;
  const giftResaleStarsCommission = appConfig.stars_stargift_resale_commission_permille ?? 850;
  const giftResaleTonCommission = appConfig.ton_stargift_resale_commission_permille ?? 900;

  return {
    ...Object.fromEntries(Object.keys(APP_CONFIG_TYPE_FOR_LIMIT).map((name) => [name, read(name)])),
    aiToneExamples:               appConfig.aicompose_tone_examples_num ?? 3,
    aiTonePromptLength:           appConfig.aicompose_tone_prompt_length_max ?? 1024,
    aiToneTitleLength:            appConfig.aicompose_tone_title_length_max ?? 12,
    albumSize:                    MESSAGES_ALBUM_MAX_SIZE,
    antiSpamMinGroupSize:         appConfig.telegram_antispam_group_size_min ?? 0,
    boostsPerGift:                appConfig.boosts_per_sent_gift ?? 1,
    chatlistUpdatePeriod:         appConfig.chatlist_update_period ?? 3600,
    checklistItemLength:          appConfig.todo_item_length_max ?? 255,
    checklistItems:               appConfig.todo_items_max ?? 10,
    fileSize:                     fileParts * FILE_PART_SIZE,
    giftResaleStarsCommission:    giftResaleStarsCommission / 1000,
    giftResaleStarsMax:           appConfig.stars_stargift_resale_amount_max ?? 0,
    giftResaleStarsMin:           appConfig.stars_stargift_resale_amount_min ?? 0,
    giftResaleTonCommission:      giftResaleTonCommission / 1000,
    giftResaleTonMax:             appConfig.ton_stargift_resale_amount_max ?? 0,
    giftResaleTonMin:             appConfig.ton_stargift_resale_amount_min ?? 0,
    giveawayBoostsPerPremium:     appConfig.giveaway_boosts_per_premium ?? 1,
    giveawayCountries:            appConfig.giveaway_countries_max ?? 10,
    giveawayPeers:                appConfig.giveaway_add_peers_max ?? 10,
    giveawayPeriod:               appConfig.giveaway_period_max ?? 604800,
    groupEmojiPackLevel:          appConfig.group_emoji_stickers_level_min ?? 0,
    hiddenMembersMinGroupSize:    appConfig.hidden_members_group_size_min ?? 0,
    messageLength:                config.message_length_max ?? 4096,
    noForwardsRequestPeriod:      appConfig.no_forwards_request_expire_period ?? 86400,
    paidMessageCommission:        paidMessageCommission / 1000,
    paidPostStars:                appConfig.stars_paid_post_amount_max ?? 10000,
    paidReactionStars:            appConfig.stars_paid_reaction_amount_max ?? 2500,
    passkeys:                     appConfig.passkeys_account_passkeys_max ?? 0,
    photoMimeTypes:               [...SERVER_IMAGE_MIME_TYPES],
    pollAnswers:                  appConfig.poll_answers_max ?? 12,
    pollClosePeriod:              appConfig.poll_close_period_max ?? 2628000,
    pollCountries:                appConfig.poll_countries_max ?? 12,
    quoteLength:                  appConfig.quote_length_max ?? 1024,
    ringtoneDuration:             appConfig.ringtone_duration_max ?? 5,
    ringtoneSize:                 appConfig.ringtone_size_max ?? (300 * 1024),
    ringtonesSaved:               appConfig.ringtone_saved_count_max ?? 100,
    starsUsdSellRate:             (appConfig.stars_usd_sell_rate_x1000 ?? 0) / 100000,
    starsUsdWithdrawRate:         (appConfig.stars_usd_withdraw_rate_x1000 ?? 0) / 100000,
    storiesStealthFuturePeriod:   appConfig.stories_stealth_future_period ?? 1500,
    storiesStealthPastPeriod:     appConfig.stories_stealth_past_period ?? 300,
    subscriptionStars:            appConfig.stars_subscription_amount_max ?? 2500,
    suggestedPostRewardHours:     SUGGESTED_POST_WAIT_FOR_REWARD_HOURS,
    suggestedPostStarsCommission: suggestedPostCommission / 1000,
    suggestedPostStarsMax:        appConfig.stars_suggested_post_amount_max ?? 100000,
    suggestedPostStarsMin:        appConfig.stars_suggested_post_amount_min ?? 5,
    supergroupSize:               config.megagroup_size_max ?? 200000,
    tonUsdRate:                   appConfig.ton_usd_rate ?? 0,
    topicColors:                  TOPIC_COLORS
  };
}
