import {getHexColorFromTelegramColor} from '@helpers/color';
import {isDeletedOrEmptyPeer} from '@helpers/isDeletedOrUnavailableError';
import hasRights from '@appManagers/utils/chats/hasRights';
import getPeerPhoto from '@appManagers/utils/peers/getPeerPhoto';
import {
  formatWorkHoursSummary,
  timeStringToMinutes,
  workHoursToDaysModel
} from '@components/vueTabs/business/businessModel';

const WEEKDAY_SHORT_TO_INDEX = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6
};

const TELEGRAM_DC_LOCATIONS = {
  1: 'Miami, FL',
  2: 'Amsterdam',
  3: 'Miami, FL',
  4: 'Amsterdam',
  5: 'Singapore'
};

export const SHARED_MEDIA_COUNTER_FILTERS = [
  {_: 'inputMessagesFilterPhotos'},
  {_: 'inputMessagesFilterVideo'},
  {_: 'inputMessagesFilterDocument'},
  {_: 'inputMessagesFilterMusic'},
  {_: 'inputMessagesFilterUrl'},
  {_: 'inputMessagesFilterRoundVoice'},
  {_: 'inputMessagesFilterGif'}
];

const SHARED_MEDIA_ROW_DEFINITIONS = [
  {id: 'photos', icon: 'image', langKey: 'Photos', mediaTab: 'media', mediaFilter: 'inputMessagesFilterPhotos'},
  {id: 'videos', icon: 'play', langKey: 'Videos', mediaTab: 'media', mediaFilter: 'inputMessagesFilterVideo'},
  {id: 'files', icon: 'document', langKey: 'Files', mediaTab: 'files'},
  {id: 'music', icon: 'music', langKey: 'MusicFiles', mediaTab: 'music'},
  {id: 'links', icon: 'link', langKey: 'Links', mediaTab: 'links'},
  {id: 'voice', icon: 'microphone', langKey: 'Voice', mediaTab: 'voice'},
  {id: 'gifs', icon: 'gifs', langKey: 'GIFs', mediaTab: 'media', mediaFilter: 'inputMessagesFilterGif'}
];

export function asProfileText(value) {
  if(value === undefined || value === null) return '';
  if(typeof value === 'string') return value;
  return value.textContent || String(value);
}

export function profilePeerKey(value) {
  return value?.toString?.() || String(value || '');
}

export function isProfileSelf(peerId, myId) {
  return profilePeerKey(peerId) === profilePeerKey(myId);
}

export function getProfilePeerName(peer) {
  if(!peer || isDeletedOrEmptyPeer(peer)) return '';
  if(peer.title) return peer.title;
  return [peer.first_name, peer.last_name].filter(Boolean).join(' ').trim();
}

export function getProfileInitials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

export function isAnonymousPhoneNumber(phone, prefixes = ['888']) {
  if(!phone) return false;
  const digits = String(phone).replace(/\D/g, '');
  return prefixes.some((prefix) => digits.startsWith(String(prefix)));
}

/**
 * Radial glow emanating from behind the avatar for collectible emoji statuses,
 * matching official Telegram clients (center_color inside -> edge_color outside).
 */
export function getProfileHeaderStyle(peer) {
  const emojiStatus = peer?.emoji_status;
  if(emojiStatus?._ !== 'emojiStatusCollectible') return;
  if(emojiStatus.center_color === undefined || emojiStatus.edge_color === undefined) return;
  const center = getHexColorFromTelegramColor(emojiStatus.center_color);
  const edge = getHexColorFromTelegramColor(emojiStatus.edge_color);
  return {
    background: `radial-gradient(farthest-side at 50% var(--profile-avatar-center-y, 92px), ${center}, ${edge})`
  };
}

export function getTelegramDcLocation(dcId) {
  return TELEGRAM_DC_LOCATIONS[Number(dcId)] || '';
}

export function resolveProfileDcId(peer, fullPeer) {
  const photo = peer ? getPeerPhoto(peer) : undefined;
  if(photo?._ === 'userProfilePhoto' && photo.pFlags?.personal) {
    return fullPeer?.profile_photo?.dc_id || fullPeer?.fallback_photo?.dc_id;
  }
  return photo?.dc_id ||
    fullPeer?.chat_photo?.dc_id ||
    fullPeer?.profile_photo?.dc_id ||
    fullPeer?.fallback_photo?.dc_id;
}

export function formatProfilePeerDisplayId(numericId, peer) {
  if(numericId === undefined || numericId === null || numericId === '') return '';
  const clean = String(numericId).replace(/^-/, '');
  if(peer?._ === 'channel') return `-100${clean}`;
  if(peer?._ === 'chat') return `-${clean}`;
  return clean;
}

/**
 * Formats the peer ID and optional data center ID shown in profiles when
 * `settings.showPeerIds` is enabled.
 */
export function getProfilePeerIdDetails(peerId, peer, fullPeer, {showPeerIds, isTopic} = {}) {
  if(!showPeerIds || isTopic || peerId === undefined || peerId === null) return;
  let numericId;
  if(typeof peerId === 'number') {
    numericId = Math.abs(peerId);
  } else if(typeof peerId?.toUserId === 'function' && peerId?.isUser?.()) {
    numericId = Math.abs(peerId.toUserId());
  } else if(typeof peerId?.toChatId === 'function') {
    numericId = Math.abs(peerId.toChatId());
  } else if(peer?.id !== undefined) {
    numericId = Math.abs(Number(peer.id));
  } else {
    const parsed = Number(String(peerId).replace(/[^\d-]/g, ''));
    if(!Number.isNaN(parsed)) numericId = Math.abs(parsed);
  }
  if(!numericId) return;

  const dcId = resolveProfileDcId(peer, fullPeer);

  return {
    id: String(numericId),
    dcId
  };
}

export function getProfilePeerIdPresentation(peerId, peer, fullPeer, options = {}) {
  const details = getProfilePeerIdDetails(peerId, peer, fullPeer, options);
  if(!details) return;
  return {
    ...details,
    displayId: formatProfilePeerDisplayId(details.id, peer),
    dcLocation: details.dcId ? getTelegramDcLocation(details.dcId) : ''
  };
}

export function getProfileStatus(peer, fullPeer) {
  if(!peer) return '';
  if(peer._ === 'channel' || peer._ === 'chat') {
    if(peer.pFlags?.deactivated) return '';
    const count = Number(fullPeer?.participants_count ?? peer.participants_count ?? 0);
    if(!count || count <= 0) return '';
    const formattedCount = new Intl.NumberFormat().format(count);
    const isBroadcast = peer._ === 'channel' && !!peer.pFlags?.broadcast;
    if(isBroadcast) {
      return `${formattedCount} ${count === 1 ? 'subscriber' : 'subscribers'}`;
    }
    const base = `${formattedCount} ${count === 1 ? 'member' : 'members'}`;
    const online = Number(fullPeer?.online_count ?? 0);
    return online > 0 ? `${base}, ${new Intl.NumberFormat().format(online)} online` : base;
  }
  if(peer._ !== 'user') return '';
  if(peer.pFlags?.deleted) return 'last seen a long time ago';
  if(peer.pFlags?.bot) return 'Bot';
  if(peer.pFlags?.support) return 'Support';
  switch(peer.status?._) {
    case 'userStatusOnline':
      return 'online';
    case 'userStatusRecently':
      return 'last seen recently';
    case 'userStatusLastWeek':
      return 'last seen within a week';
    case 'userStatusLastMonth':
      return 'last seen within a month';
    case 'userStatusOffline': {
      const date = peer.status.was_online;
      if(!date) return 'last seen a long time ago';
      return `last seen ${new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(new Date(date * 1000))}`;
    }
    default:
      return 'last seen a long time ago';
  }
}

export function getProfileBirthdayDetails(birthday) {
  if(!birthday) return;
  const date = new Date(Date.UTC(birthday.year || 2000, birthday.month - 1, birthday.day));
  const label = new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'long',
    year: birthday.year ? 'numeric' : undefined,
    timeZone: 'UTC'
  }).format(date);
  let age;
  if(birthday.year) {
    const today = new Date();
    age = today.getUTCFullYear() - birthday.year;
    const beforeBirthday = today.getUTCMonth() + 1 < birthday.month ||
      today.getUTCMonth() + 1 === birthday.month && today.getUTCDate() < birthday.day;
    if(beforeBirthday) age--;
  }
  return {
    age,
    isToday: new Date().getMonth() + 1 === birthday.month && new Date().getDate() === birthday.day,
    label: age === undefined ? label : `${label} (${age} years old)`
  };
}

export function getProfileMusicDetails(music) {
  if(!music) return;
  const audio = music.attributes?.find((attribute) => attribute._ === 'documentAttributeAudio');
  const filename = music.attributes?.find((attribute) => attribute._ === 'documentAttributeFilename');
  const performer = asProfileText(audio?.performer);
  const title = asProfileText(audio?.title) || asProfileText(filename?.file_name);
  return {
    performer,
    title,
    label: [performer, title].filter(Boolean).join(' — ')
  };
}

export function getProfilePinnedGifts(gifts) {
  return (gifts || []).filter((gift) => gift?.saved?.pFlags?.pinned_to_top || gift?.pFlags?.pinned_to_top);
}

export function getProfileStoryItems(peerStories) {
  const stories = peerStories?.stories || [];
  return stories.slice(-3).reverse().map((story) => ({
    id: story.id,
    isUnread: story.id > (peerStories.max_read_id || peerStories.maxReadId || 0),
    media: story.media
  }));
}

export function extractSharedMediaCounterMap(counters = []) {
  const map = {};
  for(const item of counters) {
    const count = Number(item?.count || 0);
    switch(item?.filter?._) {
      case 'inputMessagesFilterPhotos': map.photos = count; break;
      case 'inputMessagesFilterVideo': map.videos = count; break;
      case 'inputMessagesFilterDocument': map.files = count; break;
      case 'inputMessagesFilterMusic': map.music = count; break;
      case 'inputMessagesFilterUrl': map.links = count; break;
      case 'inputMessagesFilterRoundVoice': map.voice = count; break;
      case 'inputMessagesFilterGif': map.gifs = count; break;
      default: break;
    }
  }
  return map;
}

export function buildSharedMediaCounterRows(counters = {}) {
  return SHARED_MEDIA_ROW_DEFINITIONS
    .map((def) => ({...def, count: Number(counters?.[def.id] || 0)}))
    .filter((row) => row.count > 0);
}

export function buildChatManagementSummary(peer, fullPeer) {
  if(!peer || (peer._ !== 'channel' && peer._ !== 'chat')) return;
  const isBroadcast = peer._ === 'channel' && !!peer.pFlags?.broadcast;
  const isLeft = !!peer.pFlags?.left;
  const isKicked = !!peer.pFlags?.kicked;
  const isDeactivated = !!peer.pFlags?.deactivated;
  const participantsCount = Number(fullPeer?.participants_count ?? peer.participants_count ?? 0);
  const adminsCount = Number(fullPeer?.admins_count ?? 0);
  const isAdmin = hasRights(peer, 'just_admin') || hasRights(peer, 'add_admins');
  const canManage = !isLeft && !isKicked && !isDeactivated && (
    peer._ === 'channel' ?
      !peer.pFlags?.monoforum && (isAdmin || hasRights(peer, 'change_info')) :
      hasRights(peer, 'change_info') || hasRights(peer, 'change_permissions')
  );
  const canInviteUsers = !isLeft && !isKicked && !isDeactivated && hasRights(peer, 'invite_users');
  const canViewMembers = !isDeactivated && (
    !isBroadcast ?
      hasRights(peer, 'view_participants') || participantsCount > 0 :
      isAdmin || !!fullPeer?.pFlags?.can_view_participants || participantsCount > 0
  );
  const canViewAdmins = !isDeactivated && (adminsCount > 0 || isAdmin);
  const canLeave = !isLeft && !isKicked && !isDeactivated;
  return {
    adminsCount,
    canInviteUsers,
    canLeave,
    canManage,
    canViewAdmins,
    canViewMembers,
    isBroadcast,
    leaveLangKey: isBroadcast ? 'LeaveChannelMenu' : 'LeaveMegaMenu',
    membersLangKey: isBroadcast ? 'Subscribers' : 'Members',
    membersTitleLangKey: isBroadcast ? 'PeerInfo.Subscribers' : 'GroupMembers',
    participantsCount
  };
}

function getCurrentBusinessDayAndMinutes(timezoneId, now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      hourCycle: 'h23',
      minute: '2-digit',
      timeZone: timezoneId,
      weekday: 'short'
    }).formatToParts(now);
    const weekday = parts.find((part) => part.type === 'weekday')?.value;
    const hour = Number(parts.find((part) => part.type === 'hour')?.value);
    const minute = Number(parts.find((part) => part.type === 'minute')?.value);
    const dayIndex = WEEKDAY_SHORT_TO_INDEX[weekday];
    if(dayIndex !== undefined && Number.isFinite(hour) && Number.isFinite(minute)) {
      return {dayIndex, minutes: hour * 60 + minute};
    }
  } catch{
    // Fall back to local system time when timezoneId is unsupported.
  }
  const dayIndex = (now.getDay() + 6) % 7;
  return {dayIndex, minutes: now.getHours() * 60 + now.getMinutes()};
}

export function getProfileBusinessWorkHours(workHours, now = new Date()) {
  const rawWeekly = workHours?.weekly_open || workHours?.weeklyOpen;
  if(!workHours || !Array.isArray(rawWeekly) || !rawWeekly.length) {
    return undefined;
  }
  const model = workHoursToDaysModel(workHours);
  if(!model.enabled) return undefined;
  const summary = formatWorkHoursSummary(workHours);
  const {dayIndex, minutes} = getCurrentBusinessDayAndMinutes(model.timezoneId, now);
  const today = model.days[dayIndex];
  const isOpenNow = Boolean(
    today?.enabled &&
    today.intervals.some((interval) => {
      const start = timeStringToMinutes(interval.start, -1);
      const end = timeStringToMinutes(interval.end, -1);
      return start >= 0 && end >= start && minutes >= start && minutes <= end;
    })
  );
  return {
    days: model.days.map((day) => ({
      enabled: day.enabled,
      hours: day.enabled ? day.intervals.map((interval) => `${interval.start} – ${interval.end}`).join(', ') : '',
      isToday: day.dayIndex === dayIndex,
      key: day.key,
      label: day.label,
      short: day.short
    })),
    isOpenNow,
    summary,
    timezoneId: model.timezoneId
  };
}

/**
 * Builds the contextual top action bar matching tdesktop's info_profile_top_bar.cpp:
 * - Broadcast channels: Mute, Discuss (if linked_chat_id) or Share/QR, Manage (if admin) or Report, More
 * - Groups: Mute, Manage (if admin) or Share/QR, Message/Search, More
 * - Users / Bots: Message, Mute, Call (if available) or Share/QR, More
 */
export function buildProfileHeaderActions(snapshot) {
  if(!snapshot || snapshot.isDeleted || snapshot.unavailable) return [];
  const peer = snapshot.peer;
  const fullPeer = snapshot.fullPeer;
  const capabilities = snapshot.capabilities || {};
  const chatManagement = snapshot.chatManagement;
  const muted = !!snapshot.muted;
  const hasError = !!snapshot.error;
  const hasMore = Boolean(snapshot.moreItems?.length);
  const isBroadcast = Boolean(chatManagement?.isBroadcast ?? (peer?._ === 'channel' && peer.pFlags?.broadcast));
  const isGroup = !isBroadcast && Boolean(chatManagement || peer?._ === 'chat' || peer?._ === 'channel');

  const muteAction = {
    action: 'toggleMute',
    disabled: hasError,
    icon: muted ? 'unmute' : 'mute',
    id: 'mute',
    label: muted ? 'ChatList.Context.Unmute' : 'ChatList.Context.Mute',
    value: !muted
  };

  const moreAction = {
    action: 'more',
    disabled: !hasMore,
    icon: 'more',
    id: 'more',
    isMore: true,
    label: 'More'
  };

  const canManage = Boolean(capabilities.manage ?? chatManagement?.canManage);
  const manageAction = {
    action: 'manage',
    disabled: hasError,
    icon: 'edit',
    id: 'manage',
    label: 'Edit'
  };

  const shareLinkOrQrAction = snapshot.link ? {
    action: 'openLink',
    disabled: hasError,
    icon: 'forward',
    id: 'share',
    label: 'Share'
  } : {
    action: 'qr',
    disabled: hasError || capabilities.qr === false,
    icon: 'qr',
    id: 'qr',
    label: 'QRCode.Title'
  };

  if(isBroadcast) {
    const actions = [muteAction];
    if(fullPeer?.linked_chat_id) {
      actions.push({
        action: 'openDiscussion',
        disabled: hasError || capabilities.discuss === false,
        icon: 'comments',
        id: 'discuss',
        label: 'PeerInfo.Discussion'
      });
    } else {
      actions.push(shareLinkOrQrAction);
    }
    if(canManage) {
      actions.push(manageAction);
    } else if(capabilities.report) {
      actions.push({
        action: 'report',
        disabled: hasError,
        icon: 'flag',
        id: 'report',
        label: 'ReportChat'
      });
    }
    actions.push(moreAction);
    return actions;
  }

  if(isGroup) {
    const actions = [muteAction];
    actions.push(canManage ? manageAction : shareLinkOrQrAction);
    if(capabilities.search && !capabilities.message) {
      actions.push({
        action: 'search',
        disabled: hasError,
        icon: 'search',
        id: 'search',
        label: 'Search'
      });
    } else {
      actions.push({
        action: 'message',
        disabled: !capabilities.message,
        icon: 'message',
        id: 'message',
        label: 'Message'
      });
    }
    actions.push(moreAction);
    return actions;
  }

  const actions = [{
    action: 'message',
    disabled: !capabilities.message,
    icon: 'message',
    id: 'message',
    label: 'Message'
  }, muteAction];

  if(capabilities.call) {
    actions.push({
      action: 'call',
      disabled: false,
      icon: 'phone',
      id: 'call',
      label: 'Call'
    });
  } else if(capabilities.shareContact) {
    actions.push({
      action: 'share',
      disabled: hasError,
      icon: 'forward',
      id: 'share',
      label: 'Share'
    });
  } else {
    actions.push(shareLinkOrQrAction);
  }

  actions.push(moreAction);
  return actions;
}

export function getRecommendedBotPeerId(bot) {
  return bot?.id?.toPeerId?.(false) || bot?.id;
}

export function getRecommendedBotName(bot, fallbackLabel = '') {
  const name = [bot?.first_name, bot?.last_name].filter(Boolean).join(' ');
  return name || (bot?.username ? `@${bot.username}` : fallbackLabel);
}

const TELEGRAM_ABOUT_WHITELISTED_DOMAINS = Object.freeze([
  't.me',
  'telegram.me',
  'telegram.dog'
]);

/**
 * Mirrors tdesktop's Info::Profile::AboutWithEntities (`info_profile_values.cpp`):
 * - Always allows mentions and Telegram links;
 * - Allows hashtags on channels, groups, and bots;
 * - Allows bot commands on bots;
 * - Restricts external non-Telegram URLs on basic chats, megagroups, and non-premium users.
 */
export function getProfileAboutEntityPolicy(peer) {
  const isUser = peer?._ === 'user';
  const isBot = isUser && Boolean(peer?.pFlags?.bot);
  const isPremium = isUser && Boolean(peer?.pFlags?.premium);
  const isChat = peer?._ === 'chat';
  const isMegagroup = peer?._ === 'channel' && Boolean(peer?.pFlags?.megagroup);

  const allowHashtags = !isUser || isBot;
  const allowBotCommands = isBot;
  const stripExternalLinks = isChat || isMegagroup || (isUser && !isBot && !isPremium);

  return {
    allowHashtags,
    allowBotCommands,
    stripExternalLinks,
    whitelistedDomains: stripExternalLinks ? TELEGRAM_ABOUT_WHITELISTED_DOMAINS : undefined
  };
}

export function filterProfileAboutEntities(entities, peer) {
  if(!Array.isArray(entities) || !entities.length) return [];
  const policy = getProfileAboutEntityPolicy(peer);
  return entities.filter((entity) => {
    if(!entity?._) return false;
    if((entity._ === 'messageEntityHashtag' || entity._ === 'messageEntityCashtag') && !policy.allowHashtags) {
      return false;
    }
    if(entity._ === 'messageEntityBotCommand' && !policy.allowBotCommands) {
      return false;
    }
    return true;
  });
}

export function getProfileAboutLabelKey(peer) {
  return peer?._ === 'user' ? 'UserBio' : 'DescriptionPlaceholder';
}
