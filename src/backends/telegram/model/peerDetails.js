import {fromRestrictions} from '../rights';
import {chatPeerId, EMPTY_LIST, refPeerId, userPeerId} from './values';

const EMPTY_GRAPH_ERROR_RE = /\b(EMPTY|NOT_ENOUGH_DATA|NO_DATA|STATS_GRAPH_EMPTY|GRAPH_EMPTY|BROADCAST_REQUIRED|CHAT_ADMIN_REQUIRED)\b/i;

const point = (geo) => (geo?._ === 'geoPoint' ? {latitude: geo.lat, longitude: geo.long} : undefined);

function workHours(full) {
  const hours = full?.business_work_hours;
  return hours && {
    timezoneId: hours.timezone_id,
    weekly: hours.weekly_open.map((open) => ({startMinute: open.start_minute, endMinute: open.end_minute}))
  };
}

function location(full) {
  const business = full?.business_location;
  return business && {address: business.address, point: point(business.geo_point)};
}

function greetingMessage(full) {
  const greeting = full?.business_greeting_message;
  return greeting && {
    shortcutId: greeting.shortcut_id,
    recipients: greeting.recipients,
    noActivityDays: greeting.no_activity_days
  };
}

function awayMessage(full) {
  const away = full?.business_away_message;
  return away && {
    shortcutId: away.shortcut_id,
    recipients: away.recipients,
    schedule: away.schedule,
    offlineOnly: !!away.pFlags?.offline_only
  };
}

function starsRating(full) {
  const rating = full?.stars_rating;
  const pending = full?.stars_my_pending_rating;
  return rating && {
    level: rating.level,
    stars: +rating.stars,
    currentLevelStars: +rating.current_level_stars,
    nextLevelStars: rating.next_level_stars,
    pending: pending && {
      level: pending.level,
      stars: +pending.stars,
      currentLevelStars: +pending.current_level_stars,
      nextLevelStars: pending.next_level_stars,
      date: full.stars_my_pending_rating_date
    }
  };
}

export default {
  reportedParticipantsCount: (peer) => peer?.participants_count,
  onlineCount: (full) => full?.online_count,
  adminsCount: (full) => full?.admins_count,
  removedCount: (full) => full?.kicked_count,
  joinRequests: (full) => (full?.requests_pending === undefined ? undefined : {
    count: full.requests_pending,
    recentPeerIds: (full.recent_requesters || EMPTY_LIST).map(userPeerId)
  }),
  linkedMonoforumPeerId: (chat) => chatPeerId(chat?.linked_monoforum_id),
  linkedDiscussionPeerId: (full) => chatPeerId(full?.linked_chat_id),
  timezoneOffsetMinutes: (zone) => zone ? zone.utc_offset / 60 : 0,
  communityLinkedPeers: (full) => full?.linked_peers || EMPTY_LIST,
  pendingLinkRequestsCount: (full) => full?.peer_link_requests_pending,
  migratedToPeerId: (chat) => chatPeerId(chat?.migrated_to?.channel_id),
  defaultSendAsPeerId: (full) => refPeerId(full?.default_send_as),
  pinnedMessageId: (full) => full?.pinned_msg_id,
  autoDeletePeriod: (full) => full?.ttl_period,
  notifySettings: (full) => full?.notify_settings,
  restrictionReasons: (peer) => peer?.restriction_reason || EMPTY_LIST,
  subscriptionUntil: (chat) => chat?.subscription_until_date,
  chargedMessageStars: (settings) => settings?.charge_paid_message_stars,
  dataCenterId: (photo) => photo?.dc_id,
  profilePhotos: (full) => full && {
    main: full.profile_photo || full.chat_photo,
    fallback: full.fallback_photo,
    personal: full.personal_photo
  },
  commonChatsCount: (full) => full?.common_chats_count,
  giftsCount: (full) => full?.stargifts_count,
  disallowedGifts: (full) => full?.disallowed_gifts,
  starsRating,
  personalChannel: (full) => (full?.personal_channel_id ? {
    peerId: chatPeerId(full.personal_channel_id),
    messageId: full.personal_channel_message
  } : undefined),
  mainProfileTab: (full) => full?.main_tab,
  savedMusic: (full) => full?.saved_music,
  businessProfile: (full) => full && {
    workHours: workHours(full),
    location: location(full),
    intro: full.business_intro,
    greetingMessage: greetingMessage(full),
    awayMessage: awayMessage(full)
  },
  connectedBot: (settingsOrBot) => {
    if(settingsOrBot?._ === 'connectedBot') {
      return settingsOrBot.bot_id ? {peerId: userPeerId(settingsOrBot.bot_id)} : undefined;
    }
    return settingsOrBot?.business_bot_id ? {
      peerId: userPeerId(settingsOrBot.business_bot_id),
      manageUrl: settingsOrBot.business_bot_manage_url
    } : undefined;
  },
  unknownSenderInfo: (settings) => settings && {
    phoneCountry: settings.phone_country,
    registrationMonth: settings.registration_month,
    nameChangedAt: settings.name_change_date,
    photoChangedAt: settings.photo_change_date
  },
  privateForwardName: (full) => full?.private_forward_name,
  chatReactions: (full) => full?.available_reactions,
  reactionsLimit: (full) => full?.reactions_limit,
  slowModeSeconds: (full) => full?.slowmode_seconds,
  appliedBoosts: (full) => full?.boosts_applied,
  boostsToUnrestrict: (full) => full?.boosts_unrestrict,
  guardBotPeerId: (full) => userPeerId(full?.guard_bot_id),
  botActiveUsers: (user) => user?.bot_active_users,
  inlinePlaceholder: (user) => user?.bot_inline_placeholder,
  botInfos: (full) => (full?.bot_info ? [].concat(full.bot_info) : EMPTY_LIST),
  botProfile: (botInfo) => botInfo && {
    peerId: userPeerId(botInfo.user_id),
    verifier: botInfo.verifier_settings && {
      company: botInfo.verifier_settings.company,
      description: botInfo.verifier_settings.custom_description,
      canEdit: !!botInfo.verifier_settings.pFlags.can_modify_custom_description
    },
    hasPreviews: !!botInfo.pFlags?.has_preview_medias,
    menuButton: botInfo.menu_button,
    privacyPolicyUrl: botInfo.privacy_policy_url,
    description: botInfo.description,
    descriptionPhoto: botInfo.description_photo,
    descriptionDocument: botInfo.description_document
  },
  botAppColors: (botInfo, isDark) => {
    const settings = botInfo?.app_settings;
    return settings && {
      background: isDark ? settings.background_dark_color : settings.background_color,
      header: isDark ? settings.header_dark_color : settings.header_color
    };
  },
  attachMenuBot: (attachMenuBot) => attachMenuBot && {
    peerId: userPeerId(attachMenuBot.bot_id),
    shortName: attachMenuBot.short_name,
    peerTypes: attachMenuBot.peer_types || EMPTY_LIST
  },
  defaultBannedRights: (chat) => fromRestrictions(chat?.default_banned_rights),
  emojiStatus: (peer) => peer?.emoji_status,
  verificationIconId: (peer) => peer?.bot_verification_icon,
  verificationDescription: (full) => full?.bot_verification?.description,
  profileColor: (peer) => peer?.profile_color,
  colorDetails: (color) => color && {
    colorId: color.color_id ?? color.color,
    patternEmojiId: color.background_emoji_id,
    giftEmojiId: color.gift_emoji_id,
    accentColor: color.accent_color,
    darkAccentColor: color.dark_accent_color,
    colors: color.colors,
    darkColors: color.dark_colors
  },
  chatThemeEmoji: (full) => full?.theme?.emoticon || full?.theme_emoticon,
  primaryInviteLink: (full) => full?.exported_invite?.link,
  primaryInvite: (full) => full?.exported_invite,
  lastSeenAt: (peer) => peer?.status?.was_online,
  requestedByPeerId: (request) => userPeerId(request?.requested_by),
  photoId: (photo) => photo?.photo_id,
  businessScheduleDetails: (schedule) => schedule && {
    startDate: schedule.start_date,
    endDate: schedule.end_date
  },
  businessRecipientsDetails: (recipients) => recipients && {
    users: recipients.users || EMPTY_LIST,
    excludeUsers: recipients.exclude_users || EMPTY_LIST
  },
  boostDetails: (boost) => boost && {
    peerId: userPeerId(boost.user_id),
    stars: boost.stars,
    multiplier: boost.multiplier,
    expires: boost.expires
  },
  boostsStatusDetails: (status) => status && {
    level: status.level,
    boosts: status.boosts,
    nextLevelBoosts: status.next_level_boosts,
    boostUrl: status.boost_url
  },
  statsPeriod: (period) => period && {
    minDate: period.min_date,
    maxDate: period.max_date
  },
  statsGraphDetails: (graph) => graph && {
    data: graph.json?.data,
    token: graph.token,
    zoomToken: graph.zoom_token,
    error: graph.error,
    empty: graph._ === 'statsGraphError' && (!graph.error || EMPTY_GRAPH_ERROR_RE.test(graph.error))
  },
  statsInteractionDetails: (item) => item && {
    msgId: item.msg_id,
    storyId: item.story_id,
    views: item.views,
    forwards: item.forwards,
    reactions: item.reactions
  },
  statsTopMemberDetails: (item) => item && {
    peerId: userPeerId(item.user_id),
    messages: item.messages,
    avgChars: item.avg_chars,
    deleted: item.deleted,
    banned: item.banned,
    kicked: item.kicked,
    invitations: item.invitations
  },
  statsOverviewDetails: (stats) => stats && {
    graphs: {
      growth: stats.growth_graph,
      followers: stats.followers_graph,
      mute: stats.mute_graph,
      topHours: stats.top_hours_graph,
      interactions: stats.interactions_graph,
      ivInteractions: stats.iv_interactions_graph,
      viewsBySource: stats.views_by_source_graph,
      newFollowersBySource: stats.new_followers_by_source_graph,
      languages: stats.languages_graph,
      reactionsByEmotion: stats.reactions_by_emotion_graph,
      storyInteractions: stats.story_interactions_graph,
      storyReactionsByEmotion: stats.story_reactions_by_emotion_graph,
      members: stats.members_graph,
      newMembersBySource: stats.new_members_by_source_graph,
      messages: stats.messages_graph,
      actions: stats.actions_graph,
      weekdays: stats.weekdays_graph,
      views: stats.views_graph,
      votes: stats.votes_graph
    },
    period: stats.period,
    followers: stats.followers,
    enabledNotifications: stats.enabled_notifications,
    viewsPerPost: stats.views_per_post,
    sharesPerPost: stats.shares_per_post,
    reactionsPerPost: stats.reactions_per_post,
    viewsPerStory: stats.views_per_story,
    sharesPerStory: stats.shares_per_story,
    reactionsPerStory: stats.reactions_per_story,
    members: stats.members,
    messages: stats.messages,
    viewers: stats.viewers,
    posters: stats.posters,
    recentPostsInteractions: stats.recent_posts_interactions,
    topPosters: stats.top_posters,
    topAdmins: stats.top_admins,
    topInviters: stats.top_inviters
  },
  statsValueDetails: (value) => value && {
    current: value.current,
    previous: value.previous,
    approximate: !!value.approximate,
    part: value.part,
    total: value.total
  },
  channelLocationDetails: (location) => location && {
    address: location.address,
    point: point(location.geo_point)
  }
};
