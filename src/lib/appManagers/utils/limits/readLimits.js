import {DEFAULT_SESSION_LIMITS, SUGGESTED_POST_DEFAULT_STARS_COMMISSION} from '@backend/constants';
import readAppConfigLimit from './readAppConfigLimit';

const FILE_PART_SIZE = 512 * 1024;

const PREMIUM_LIMIT_DEFAULTS = Object.freeze({
  aiTonesSaved:          20,
  bioLength:             140,
  captionLength:         4096,
  chatsPerFolder:        200,
  favoriteStickers:      10,
  folderInviteLinks:     100,
  folders:               30,
  joinedChannels:        1000,
  joinedSharedFolders:   20,
  pinnedDialogs:         10,
  pinnedDialogsInFolder: 200,
  pinnedSavedDialogs:    100,
  pinnedTopics:          5,
  publicLinks:           20,
  reactionsPerMessage:   3,
  savedGifs:             400,
  similarChannels:       100
});

const APP_CONFIG_LIMITS = Object.freeze({
  aiTonesSaved:          ['aiTonesSaved', DEFAULT_SESSION_LIMITS.aiTonesSaved],
  bioLength:             ['bio', DEFAULT_SESSION_LIMITS.bioLength],
  captionLength:         ['caption', DEFAULT_SESSION_LIMITS.captionLength],
  chatsPerFolder:        ['folderPeers', DEFAULT_SESSION_LIMITS.chatsPerFolder],
  favoriteStickers:      ['favedStickers', DEFAULT_SESSION_LIMITS.favoriteStickers],
  folderInviteLinks:     ['chatlistInvites', DEFAULT_SESSION_LIMITS.folderInviteLinks],
  folders:               ['folders', DEFAULT_SESSION_LIMITS.folders],
  joinedChannels:        ['channels', DEFAULT_SESSION_LIMITS.joinedChannels],
  joinedSharedFolders:   ['chatlistsJoined', DEFAULT_SESSION_LIMITS.joinedSharedFolders],
  pinnedDialogs:         ['pin', DEFAULT_SESSION_LIMITS.pinnedDialogs],
  pinnedDialogsInFolder: ['folderPin', DEFAULT_SESSION_LIMITS.pinnedDialogsInFolder],
  pinnedSavedDialogs:    ['savedPin', DEFAULT_SESSION_LIMITS.pinnedSavedDialogs],
  pinnedTopics:          ['topicPin', DEFAULT_SESSION_LIMITS.pinnedTopics],
  publicLinks:           ['links', DEFAULT_SESSION_LIMITS.publicLinks],
  reactionsPerMessage:   ['reactions', DEFAULT_SESSION_LIMITS.reactionsPerMessage],
  savedGifs:             ['gifs', DEFAULT_SESSION_LIMITS.savedGifs],
  similarChannels:       ['recommendedChannels', DEFAULT_SESSION_LIMITS.similarChannels]
});

/** The limits of the `session.getLimits` contract, read from Telegram's two configs. */
export default function readLimits(appConfig = {}, config = {}, isPremium = false) {
  const read = (name, [appConfigType, freeDefault]) =>
    readAppConfigLimit(appConfig, appConfigType, isPremium) ??
    (isPremium ? PREMIUM_LIMIT_DEFAULTS[name] : freeDefault);
  const fileParts = readAppConfigLimit(appConfig, 'uploadFileParts', isPremium);
  const suggestedPostCommission = appConfig.stars_suggested_post_commission_permille ?? SUGGESTED_POST_DEFAULT_STARS_COMMISSION;
  const paidMessageCommission = appConfig.stars_paid_message_commission_permille;
  const giftResaleStarsCommission = appConfig.stars_stargift_resale_commission_permille;
  const giftResaleTonCommission = appConfig.ton_stargift_resale_commission_permille;

  return {
    ...DEFAULT_SESSION_LIMITS,
    ...Object.fromEntries(Object.entries(APP_CONFIG_LIMITS).map(([name, spec]) => [name, read(name, spec)])),
    aiToneExamples:               appConfig.aicompose_tone_examples_num ?? DEFAULT_SESSION_LIMITS.aiToneExamples,
    aiTonePromptLength:           appConfig.aicompose_tone_prompt_length_max ?? DEFAULT_SESSION_LIMITS.aiTonePromptLength,
    aiToneTitleLength:            appConfig.aicompose_tone_title_length_max ?? DEFAULT_SESSION_LIMITS.aiToneTitleLength,
    antiSpamMinGroupSize:         appConfig.telegram_antispam_group_size_min ?? DEFAULT_SESSION_LIMITS.antiSpamMinGroupSize,
    boostsPerGift:                appConfig.boosts_per_sent_gift ?? DEFAULT_SESSION_LIMITS.boostsPerGift,
    chatlistUpdatePeriod:         appConfig.chatlist_update_period ?? DEFAULT_SESSION_LIMITS.chatlistUpdatePeriod,
    checklistItemLength:          appConfig.todo_item_length_max ?? DEFAULT_SESSION_LIMITS.checklistItemLength,
    checklistItems:               appConfig.todo_items_max ?? DEFAULT_SESSION_LIMITS.checklistItems,
    fileSize:                     fileParts !== undefined ? fileParts * FILE_PART_SIZE : (isPremium ? 8000 * FILE_PART_SIZE : DEFAULT_SESSION_LIMITS.fileSize),
    giftConversionPeriod:         appConfig.stargifts_convert_period_max ?? DEFAULT_SESSION_LIMITS.giftConversionPeriod,
    giftResaleStarsCommission:    giftResaleStarsCommission !== undefined ? giftResaleStarsCommission / 1000 : DEFAULT_SESSION_LIMITS.giftResaleStarsCommission,
    giftResaleStarsMax:           appConfig.stars_stargift_resale_amount_max ?? DEFAULT_SESSION_LIMITS.giftResaleStarsMax,
    giftResaleStarsMin:           appConfig.stars_stargift_resale_amount_min ?? DEFAULT_SESSION_LIMITS.giftResaleStarsMin,
    giftResaleTonCommission:      giftResaleTonCommission !== undefined ? giftResaleTonCommission / 1000 : DEFAULT_SESSION_LIMITS.giftResaleTonCommission,
    giftResaleTonMax:             appConfig.ton_stargift_resale_amount_max ?? DEFAULT_SESSION_LIMITS.giftResaleTonMax,
    giftResaleTonMin:             appConfig.ton_stargift_resale_amount_min ?? DEFAULT_SESSION_LIMITS.giftResaleTonMin,
    giveawayBoostsPerPremium:     appConfig.giveaway_boosts_per_premium ?? DEFAULT_SESSION_LIMITS.giveawayBoostsPerPremium,
    giveawayCountries:            appConfig.giveaway_countries_max ?? DEFAULT_SESSION_LIMITS.giveawayCountries,
    giveawayPeers:                appConfig.giveaway_add_peers_max ?? DEFAULT_SESSION_LIMITS.giveawayPeers,
    giveawayPeriod:               appConfig.giveaway_period_max ?? DEFAULT_SESSION_LIMITS.giveawayPeriod,
    groupEmojiPackLevel:          appConfig.group_emoji_stickers_level_min ?? DEFAULT_SESSION_LIMITS.groupEmojiPackLevel,
    hiddenMembersMinGroupSize:    appConfig.hidden_members_group_size_min ?? DEFAULT_SESSION_LIMITS.hiddenMembersMinGroupSize,
    messageLength:                config.message_length_max ?? DEFAULT_SESSION_LIMITS.messageLength,
    noForwardsRequestPeriod:      appConfig.no_forwards_request_expire_period ?? DEFAULT_SESSION_LIMITS.noForwardsRequestPeriod,
    paidMessageCommission:        paidMessageCommission !== undefined ? paidMessageCommission / 1000 : DEFAULT_SESSION_LIMITS.paidMessageCommission,
    paidPostStars:                appConfig.stars_paid_post_amount_max ?? DEFAULT_SESSION_LIMITS.paidPostStars,
    paidReactionStars:            appConfig.stars_paid_reaction_amount_max ?? DEFAULT_SESSION_LIMITS.paidReactionStars,
    passkeys:                     appConfig.passkeys_account_passkeys_max ?? DEFAULT_SESSION_LIMITS.passkeys,
    pollAnswerDeletePeriod:       appConfig.poll_answer_delete_period ?? DEFAULT_SESSION_LIMITS.pollAnswerDeletePeriod,
    pollAnswers:                  appConfig.poll_answers_max ?? DEFAULT_SESSION_LIMITS.pollAnswers,
    pollClosePeriod:              appConfig.poll_close_period_max ?? DEFAULT_SESSION_LIMITS.pollClosePeriod,
    pollCountries:                appConfig.poll_countries_max ?? DEFAULT_SESSION_LIMITS.pollCountries,
    quoteLength:                  appConfig.quote_length_max ?? DEFAULT_SESSION_LIMITS.quoteLength,
    ringtoneDuration:             appConfig.ringtone_duration_max ?? DEFAULT_SESSION_LIMITS.ringtoneDuration,
    ringtoneSize:                 appConfig.ringtone_size_max ?? DEFAULT_SESSION_LIMITS.ringtoneSize,
    ringtonesSaved:               appConfig.ringtone_saved_count_max ?? DEFAULT_SESSION_LIMITS.ringtonesSaved,
    starsUsdSellRate:             appConfig.stars_usd_sell_rate_x1000 !== undefined ? appConfig.stars_usd_sell_rate_x1000 / 100000 : DEFAULT_SESSION_LIMITS.starsUsdSellRate,
    starsUsdWithdrawRate:         appConfig.stars_usd_withdraw_rate_x1000 !== undefined ? appConfig.stars_usd_withdraw_rate_x1000 / 100000 : DEFAULT_SESSION_LIMITS.starsUsdWithdrawRate,
    storiesStealthFuturePeriod:   appConfig.stories_stealth_future_period ?? DEFAULT_SESSION_LIMITS.storiesStealthFuturePeriod,
    storiesStealthPastPeriod:     appConfig.stories_stealth_past_period ?? DEFAULT_SESSION_LIMITS.storiesStealthPastPeriod,
    subscriptionStars:            appConfig.stars_subscription_amount_max ?? DEFAULT_SESSION_LIMITS.subscriptionStars,
    suggestedPostStarsCommission: suggestedPostCommission / 1000,
    suggestedPostStarsMax:        appConfig.stars_suggested_post_amount_max ?? DEFAULT_SESSION_LIMITS.suggestedPostStarsMax,
    suggestedPostStarsMin:        appConfig.stars_suggested_post_amount_min ?? DEFAULT_SESSION_LIMITS.suggestedPostStarsMin,
    supergroupSize:               config.megagroup_size_max ?? DEFAULT_SESSION_LIMITS.supergroupSize,
    tonUsdRate:                   appConfig.ton_usd_rate ?? DEFAULT_SESSION_LIMITS.tonUsdRate
  };
}
