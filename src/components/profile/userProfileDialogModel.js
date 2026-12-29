import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import {
  formatWorkHoursSummary,
  timeStringToMinutes,
  workHoursToDaysModel
} from '@components/vueTabs/business/businessModel';
import {isDeletedOrEmptyPeer} from '@helpers/isDeletedOrUnavailableError';
import {appSettings as defaultAppSettings} from '@stores/appSettings';
import {
  asProfileText,
  getProfileBirthdayDetails,
  getProfileHeaderStyle,
  getProfileMusicDetails,
  getProfilePeerIdDetails,
  getProfilePinnedGifts,
  getProfileStoryItems,
  isProfileSelf
} from './profilePresentation';

const WEEKDAY_SHORT_TO_INDEX = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6
};

export const ProfileDialogSection = Object.freeze({
  posts: 'stories',
  sharedMedia: 'media',
  commonGroups: 'groups'
});

function getCurrentDayAndMinutes(timezoneId, now = new Date()) {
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

export function formatProfileBusinessWorkHours(workHours, now = new Date()) {
  const rawWeekly = workHours?.weekly_open || workHours?.weeklyOpen;
  if(!workHours || !Array.isArray(rawWeekly) || !rawWeekly.length) {
    return undefined;
  }
  const model = workHoursToDaysModel(workHours);
  if(!model.enabled) return undefined;
  const summary = formatWorkHoursSummary(workHours);
  const {dayIndex, minutes} = getCurrentDayAndMinutes(model.timezoneId, now);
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
      key: day.key,
      label: day.label,
      short: day.short
    })),
    isOpenNow,
    summary,
    timezoneId: model.timezoneId
  };
}

export function getUserProfileDialogCapabilities({
  peerId,
  myId,
  user,
  fullUser,
  isContact,
  isDeleted,
  unavailable
}) {
  if(isDeleted || unavailable || isDeletedOrEmptyPeer(user)) {
    return {
      addContact: false,
      block: false,
      call: false,
      editContact: false,
      message: false,
      report: false,
      shareContact: false,
      unblock: false
    };
  }
  const isSelf = isProfileSelf(peerId, myId);
  const isBot = !!user?.pFlags?.bot;
  const isSupport = !!user?.pFlags?.support;
  const blocked = !!fullUser?.pFlags?.blocked;

  return {
    addContact: !isSelf && !isBot && !isContact,
    block: !isSelf && !isSupport && !blocked,
    call: !isSelf && !isBot && !!fullUser?.pFlags?.phone_calls_available && !fullUser?.pFlags?.phone_calls_private,
    editContact: !isSelf && !!isContact,
    message: !isSelf,
    report: !isSelf && !isSupport,
    shareContact: !isSelf && !!isContact && !!user?.phone,
    unblock: !isSelf && !isSupport && blocked
  };
}

export function getUserProfileDialogEntries({fullUser, mediaCount}) {
  const storiesCount = fullUser?.stories?.stories?.length || 0;
  const hasPosts = storiesCount > 0 || !!fullUser?.pFlags?.stories_pinned_available;
  const commonGroupsCount = fullUser?.common_chats_count || 0;

  return [{
    count: storiesCount,
    section: ProfileDialogSection.posts,
    visible: hasPosts
  }, {
    count: mediaCount,
    section: ProfileDialogSection.sharedMedia,
    visible: mediaCount !== undefined
  }, {
    count: commonGroupsCount,
    section: ProfileDialogSection.commonGroups,
    visible: commonGroupsCount > 0
  }];
}

export function getUserProfileDataCenter(user, fullUser) {
  return fullUser?.profile_photo?.dc_id || user?.photo?.dc_id;
}

export function getUserProfileDialogSnapshot({
  appSettings = defaultAppSettings,
  error,
  fullUser,
  isContact,
  isDeleted,
  mediaCount,
  muted,
  myId,
  name,
  peerId,
  phone,
  personalChannel,
  pinnedGifts,
  status,
  unavailable,
  user,
  username
}) {
  const deleted = !!(isDeleted || isDeletedOrEmptyPeer(user));
  const isUnavailable = !!(unavailable || deleted);
  const usernames = getPeerActiveUsernames(user || {});
  const stories = getProfileStoryItems(fullUser?.stories);
  const music = getProfileMusicDetails(fullUser?.saved_music);
  const link = !isUnavailable && usernames[0] ? `t.me/${usernames[0]}` : undefined;
  return {
    about: isUnavailable ? '' : asProfileText(fullUser?.about),
    birthday: isUnavailable ? undefined : getProfileBirthdayDetails(fullUser?.birthday),
    bot: !isUnavailable && !!user?.pFlags?.bot,
    botInfo: isUnavailable ? undefined : fullUser?.bot_info,
    businessWorkHours: isUnavailable ? undefined : formatProfileBusinessWorkHours(fullUser?.business_work_hours),
    capabilities: getUserProfileDialogCapabilities({
      peerId,
      myId,
      user,
      fullUser,
      isContact,
      isDeleted: deleted,
      unavailable: isUnavailable
    }),
    contactNote: isUnavailable ? '' : asProfileText(fullUser?.note),
    dataCenter: isUnavailable ? undefined : getUserProfileDataCenter(user, fullUser),
    entries: isUnavailable ? [] : getUserProfileDialogEntries({fullUser, mediaCount}),
    error: isUnavailable ? undefined : error,
    fullUser,
    hasSavedMusic: !isUnavailable && !!music,
    headerStyle: isUnavailable ? undefined : getProfileHeaderStyle(user),
    isDeleted: deleted,
    isMe: isProfileSelf(peerId, myId),
    link,
    location: isUnavailable ? undefined : (fullUser?.business_location?.address || fullUser?.location?.address),
    music: isUnavailable ? undefined : music,
    muted: !!muted,
    name,
    peerId,
    peerIdDisplay: isUnavailable ? undefined : getProfilePeerIdDetails(peerId, user, fullUser, {
      showPeerIds: !!appSettings?.showPeerIds
    }),
    personalChannel: isUnavailable ? undefined : personalChannel,
    phone: isUnavailable ? undefined : phone,
    pinnedGifts: isUnavailable ? [] : getProfilePinnedGifts(pinnedGifts ?? fullUser?.pinned_gifts),
    postsCount: isUnavailable ? 0 : (fullUser?.stories?.count || stories.length),
    starsRating: isUnavailable ? undefined : fullUser?.stars_rating,
    status,
    stories: isUnavailable ? [] : stories,
    unavailable: isUnavailable,
    user: isUnavailable ? undefined : user,
    usernames: isUnavailable ? [] : usernames,
    username: isUnavailable ? '' : (username || (usernames[0] ? `@${usernames[0]}` : ''))
  };
}
