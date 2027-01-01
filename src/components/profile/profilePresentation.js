import {getHexColorFromTelegramColor} from '@helpers/color';
import {ONE_DAY_MINUTES, ONE_WEEK_MINUTES, formatSystemDate, formatSystemTimestamp, getSystemDateTimeFormat} from '@helpers/date';
import {isDeletedOrEmptyPeer} from '@helpers/isDeletedOrUnavailableError';
import {
  BUSINESS_WEEKDAYS,
  detectLocalTimezone,
  minutesToTimeString,
  timeStringToMinutes
} from '@components/vueTabs/business/businessModel';
import backend from '@backend';
import {ChatRight, EmojiStatusKind, EntityKind, PeerStatusKind, SearchFilterKind} from '@backend/model';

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

export function getSharedMediaCounterFilters() {
  return [
    backend.model.input.searchFilter(SearchFilterKind.PHOTOS),
    backend.model.input.searchFilter(SearchFilterKind.VIDEO),
    backend.model.input.searchFilter(SearchFilterKind.DOCUMENT),
    backend.model.input.searchFilter(SearchFilterKind.MUSIC),
    backend.model.input.searchFilter(SearchFilterKind.URL),
    backend.model.input.searchFilter(SearchFilterKind.ROUND_VOICE),
    backend.model.input.searchFilter(SearchFilterKind.GIF)
  ];
}

const SHARED_MEDIA_ROW_DEFINITIONS = [
  {id: 'photos', icon: 'image', langKey: 'Photos', mediaTab: 'media', mediaFilter: SearchFilterKind.PHOTOS},
  {id: 'videos', icon: 'play', langKey: 'Videos', mediaTab: 'media', mediaFilter: SearchFilterKind.VIDEO},
  {id: 'files', icon: 'document', langKey: 'Files', mediaTab: 'files'},
  {id: 'music', icon: 'music', langKey: 'MusicFiles', mediaTab: 'music'},
  {id: 'links', icon: 'link', langKey: 'Links', mediaTab: 'links'},
  {id: 'voice', icon: 'microphone', langKey: 'Voice', mediaTab: 'voice'},
  {id: 'gifs', icon: 'gifs', langKey: 'GIFs', mediaTab: 'media', mediaFilter: SearchFilterKind.GIF}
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

export function getProfilePeerName(peer, accountBackend = backend) {
  if(!peer || isDeletedOrEmptyPeer(peer, accountBackend)) {
    return '';
  }
  return accountBackend.model.peer.title(peer);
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
  const emojiStatus = backend.model.peer.emojiStatus(peer);
  if(backend.model.peer.emojiStatusKind(emojiStatus) !== EmojiStatusKind.COLLECTIBLE) return;
  const colors = backend.model.gift.backdropColors(emojiStatus);
  if(!colors || colors.center === undefined || colors.edge === undefined) return;
  const center = getHexColorFromTelegramColor(colors.center);
  const edge = getHexColorFromTelegramColor(colors.edge);
  return {
    background: `radial-gradient(farthest-side at 50% var(--profile-avatar-center-y, 92px), ${center}, ${edge})`
  };
}

function getTelegramDcLocation(dcId) {
  return TELEGRAM_DC_LOCATIONS[Number(dcId)] || '';
}

function resolveProfileDcId(peer, fullPeer) {
  const photo = backend.model.peer.photo(peer);
  const photos = backend.model.peer.profilePhotos(fullPeer);
  if(backend.model.peer.isPhotoPersonal(photo)) {
    return backend.model.peer.dataCenterId(photos?.main) || backend.model.peer.dataCenterId(photos?.fallback);
  }
  return backend.model.peer.dataCenterId(photo) ||
    backend.model.peer.dataCenterId(photos?.main) ||
    backend.model.peer.dataCenterId(photos?.fallback);
}

function formatProfilePeerDisplayId(numericId, peer) {
  if(numericId === undefined || numericId === null || numericId === '') return '';
  const clean = String(numericId).replace(/^-/, '');
  if(backend.model.peer.isChannel(peer) && !backend.model.peer.isForbidden(peer)) return `-100${clean}`;
  if(backend.model.peer.isChat(peer) && !backend.model.peer.isForbidden(peer)) return `-${clean}`;
  return clean;
}

/**
 * Formats the peer ID and optional data center ID shown in profiles when
 * `settings.showPeerIds` is enabled.
 */
function getProfilePeerIdDetails(peerId, peer, fullPeer, {showPeerIds, isTopic} = {}) {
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
  const isActiveChannel = backend.model.peer.isChannel(peer) && !backend.model.peer.isForbidden(peer);
  const isActiveChat = backend.model.peer.isChat(peer) && !backend.model.peer.isForbidden(peer);
  if(isActiveChannel || isActiveChat) {
    if(backend.model.peer.isDeactivated(peer)) return '';
    const count = Number(backend.model.peer.reportedParticipantsCount(fullPeer) ?? backend.model.peer.reportedParticipantsCount(peer) ?? 0);
    if(!count || count <= 0) return '';
    const formattedCount = new Intl.NumberFormat().format(count);
    const isBroadcast = isActiveChannel && backend.model.peer.isBroadcast(peer);
    if(isBroadcast) {
      return `${formattedCount} ${count === 1 ? 'subscriber' : 'subscribers'}`;
    }
    const base = `${formattedCount} ${count === 1 ? 'member' : 'members'}`;
    const online = Number(backend.model.peer.onlineCount(fullPeer) ?? 0);
    return online > 0 ? `${base}, ${new Intl.NumberFormat().format(online)} online` : base;
  }
  if(!backend.model.peer.isUser(peer)) return '';
  if(backend.model.peer.isDeleted(peer)) return 'last seen a long time ago';
  if(backend.model.peer.isBot(peer)) return 'Bot';
  if(backend.model.peer.isSupport(peer)) return 'Support';
  switch(backend.model.peer.statusKind(peer.status)) {
    case PeerStatusKind.ONLINE:
      return 'online';
    case PeerStatusKind.RECENTLY:
      return 'last seen recently';
    case PeerStatusKind.LAST_WEEK:
      return 'last seen within a week';
    case PeerStatusKind.LAST_MONTH:
      return 'last seen within a month';
    case PeerStatusKind.OFFLINE: {
      const date = backend.model.peer.lastSeenAt(peer);
      if(!date) return 'last seen a long time ago';
      return `last seen ${formatSystemTimestamp(date)}`;
    }
    default:
      return 'last seen a long time ago';
  }
}

export function getProfileBirthdayDetails(birthday) {
  if(!birthday) return;
  const date = new Date(Date.UTC(birthday.year || 2000, birthday.month - 1, birthday.day));
  const label = formatSystemDate(date, {
    day: 'numeric',
    month: 'long',
    year: birthday.year ? 'numeric' : undefined,
    timeZone: 'UTC'
  });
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
  const audio = backend.model.media.audioAttribute(music);
  const performer = asProfileText(audio?.performer);
  const title = asProfileText(audio?.title) || asProfileText(backend.model.media.fileName(music));
  return {
    performer,
    title,
    label: [performer, title].filter(Boolean).join(' — ')
  };
}

export function getProfilePinnedGifts(gifts) {
  return (gifts || []).filter((gift) => backend.model.gift.isSavedPinnedToTop(gift?.saved));
}

export function getProfileStoryItems(peerStories) {
  const stories = peerStories?.stories || [];
  const maxReadId = backend.model.story.maxReadId(peerStories) || peerStories?.maxReadId || 0;
  return stories.slice(-3).reverse().map((story) => ({
    id: story.id,
    isUnread: story.id > maxReadId,
    media: story.media
  }));
}

export function extractSharedMediaCounterMap(counters = []) {
  const map = {};
  for(const item of counters) {
    const count = Number(item?.count || 0);
    switch(backend.model.message.searchFilterKind(item?.filter)) {
      case SearchFilterKind.PHOTOS: map.photos = count; break;
      case SearchFilterKind.VIDEO: map.videos = count; break;
      case SearchFilterKind.DOCUMENT: map.files = count; break;
      case SearchFilterKind.MUSIC: map.music = count; break;
      case SearchFilterKind.URL: map.links = count; break;
      case SearchFilterKind.ROUND_VOICE: map.voice = count; break;
      case SearchFilterKind.GIF: map.gifs = count; break;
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
  const isActiveChannel = backend.model.peer.isChannel(peer) && !backend.model.peer.isForbidden(peer);
  const isActiveChat = backend.model.peer.isChat(peer) && !backend.model.peer.isForbidden(peer);
  if(!peer || (!isActiveChannel && !isActiveChat)) return;
  const isBroadcast = isActiveChannel && backend.model.peer.isBroadcast(peer);
  const isLeft = backend.model.peer.isLeft(peer);
  const isKicked = backend.model.peer.isKicked(peer);
  const isDeactivated = backend.model.peer.isDeactivated(peer);
  const participantsCount = Number(backend.model.peer.reportedParticipantsCount(fullPeer) ?? backend.model.peer.reportedParticipantsCount(peer) ?? 0);
  const adminsCount = Number(backend.model.peer.adminsCount(fullPeer) ?? 0);
  const isAdmin = backend.model.peer.hasRights(peer, ChatRight.JUST_ADMIN) || backend.model.peer.hasRights(peer, ChatRight.ADD_ADMINS);
  const canManage = backend.supports('chats.admin') && !isLeft && !isKicked && !isDeactivated && (
    isActiveChannel ?
      !backend.model.peer.isMonoforum(peer) && (isAdmin || backend.model.peer.hasRights(peer, ChatRight.CHANGE_INFO)) :
      backend.model.peer.hasRights(peer, ChatRight.CHANGE_INFO) || backend.model.peer.hasRights(peer, ChatRight.CHANGE_PERMISSIONS)
  );
  const groups = backend.supports('chats.groups') && !isDeactivated;
  const canLeave = groups && !isLeft && !isKicked;
  const canInviteUsers = canLeave && backend.model.peer.hasRights(peer, ChatRight.INVITE_USERS);
  const canViewMembers = groups && (
    !isBroadcast ?
      backend.model.peer.hasRights(peer, ChatRight.VIEW_PARTICIPANTS) || participantsCount > 0 :
      isAdmin || backend.model.peer.canViewParticipants(fullPeer) || participantsCount > 0
  );
  const canViewAdmins = groups && backend.supports('chats.admin') && (adminsCount > 0 || isAdmin);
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

export function getCurrentBusinessDayAndMinutes(timezoneId, now = new Date()) {
  try {
    const parts = getSystemDateTimeFormat({
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timezoneId,
      weekday: 'short'
    }, {
      locale: 'en-US',
      timeFormat: 'h23'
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
  const weekly = workHours?.weekly;
  if(!weekly?.length) {
    return undefined;
  }
  const timezoneId = workHours.timezoneId || detectLocalTimezone();
  const perDay = BUSINESS_WEEKDAYS.map((day) => ({
    dayIndex: day.index,
    key: day.key,
    label: day.label,
    short: day.short,
    enabled: false,
    intervals: []
  }));
  const openDays = new Set();
  let totalMinutes = 0;
  for(const {startMinute, endMinute} of weekly) {
    if(endMinute < startMinute) {
      continue;
    }
    const dayIndex = Math.max(0, Math.min(6, Math.floor((startMinute / ONE_DAY_MINUTES) % 7)));
    const dayOffset = dayIndex * ONE_DAY_MINUTES;
    const localStart = Math.max(0, Math.min(ONE_DAY_MINUTES - 1, startMinute - dayOffset));
    const localEnd = Math.max(localStart + 1, Math.min(ONE_DAY_MINUTES - 1, endMinute - dayOffset));
    perDay[dayIndex].enabled = true;
    perDay[dayIndex].intervals.push({
      start: minutesToTimeString(localStart),
      end: minutesToTimeString(localEnd)
    });
    openDays.add(dayIndex);
    totalMinutes += Math.max(0, endMinute - startMinute + 1);
  }
  for(const day of perDay) {
    if(!day.intervals.length) {
      day.intervals.push({start: '09:00', end: '17:00'});
    }
  }
  const summary = totalMinutes >= ONE_WEEK_MINUTES - 7 ? '24/7' : `${openDays.size}/7 days`;
  const {dayIndex, minutes} = getCurrentBusinessDayAndMinutes(timezoneId, now);
  const today = perDay[dayIndex];
  const isOpenNow = Boolean(
    today?.enabled &&
    today.intervals.some((interval) => {
      const start = timeStringToMinutes(interval.start, -1);
      const end = timeStringToMinutes(interval.end, -1);
      return start >= 0 && end >= start && minutes >= start && minutes <= end;
    })
  );
  return {
    days: perDay.map((day) => ({
      enabled: day.enabled,
      hours: day.enabled ? day.intervals.map((interval) => `${interval.start} – ${interval.end}`).join(', ') : '',
      isToday: day.dayIndex === dayIndex,
      key: day.key,
      label: day.label,
      short: day.short
    })),
    isOpenNow,
    summary,
    timezoneId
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
  const isActiveChannel = backend.model.peer.isChannel(peer) && !backend.model.peer.isForbidden(peer);
  const isActiveChat = backend.model.peer.isChat(peer) && !backend.model.peer.isForbidden(peer);
  const isBroadcast = Boolean(chatManagement?.isBroadcast ?? (isActiveChannel && backend.model.peer.isBroadcast(peer)));
  const isGroup = !isBroadcast && Boolean(chatManagement || isActiveChat || isActiveChannel);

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
    if(backend.model.peer.linkedDiscussionPeerId(fullPeer)) {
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
  const name = [backend.model.peer.firstName(bot), backend.model.peer.lastName(bot)].filter(Boolean).join(' ');
  return name || (bot?.username ? `@${bot.username}` : fallbackLabel);
}

const TELEGRAM_ABOUT_WHITELISTED_DOMAINS = new Set([
  't.me',
  'telegram.me',
  'telegram.dog'
]);

const isTelegramTrustedAboutLink = (url) => {
  try {
    return TELEGRAM_ABOUT_WHITELISTED_DOMAINS.has(new URL(url).hostname);
  } catch {
    return false;
  }
};

/**
 * Mirrors tdesktop's Info::Profile::AboutWithEntities (`info_profile_values.cpp`):
 * - Always allows mentions and Telegram links;
 * - Allows hashtags on channels, groups, and bots;
 * - Allows bot commands on bots;
 * - Restricts external non-Telegram URLs on basic chats, megagroups, and non-premium users.
 */
export function getProfileAboutEntityPolicy(peer) {
  const isUser = backend.model.peer.isUser(peer);
  const isBot = backend.model.peer.isBot(peer);
  const isPremium = isUser && backend.model.peer.isPremium(peer);
  const isChat = backend.model.peer.isChat(peer) && !backend.model.peer.isForbidden(peer);
  const isMegagroup = backend.model.peer.isChannel(peer) && !backend.model.peer.isForbidden(peer) && backend.model.peer.isMegagroup(peer);

  const allowHashtags = !isUser || isBot;
  const allowBotCommands = isBot;
  const stripExternalLinks = isChat || isMegagroup || (isUser && !isBot && !isPremium);

  return {
    allowHashtags,
    allowBotCommands,
    stripExternalLinks,
    isTrustedLink: stripExternalLinks ? isTelegramTrustedAboutLink : undefined
  };
}

export function filterProfileAboutEntities(entities, peer) {
  if(!Array.isArray(entities) || !entities.length) return [];
  const policy = getProfileAboutEntityPolicy(peer);
  return entities.filter((entity) => {
    const kind = backend.model.entity.kind(entity);
    if(kind === EntityKind.UNKNOWN) return false;
    if((kind === EntityKind.HASHTAG || kind === EntityKind.CASHTAG) && !policy.allowHashtags) {
      return false;
    }
    if(kind === EntityKind.BOT_COMMAND && !policy.allowBotCommands) {
      return false;
    }
    return true;
  });
}

export function getProfileAboutLabelKey(peer) {
  return backend.model.peer.isUser(peer) ? 'UserBio' : 'DescriptionPlaceholder';
}
