import {ONE_DAY_MINUTES, ONE_WEEK_MINUTES} from '@helpers/date';

export const BUSINESS_WEEKDAYS = [
  {index: 0, key: 'mon', label: 'Monday', short: 'Mon'},
  {index: 1, key: 'tue', label: 'Tuesday', short: 'Tue'},
  {index: 2, key: 'wed', label: 'Wednesday', short: 'Wed'},
  {index: 3, key: 'thu', label: 'Thursday', short: 'Thu'},
  {index: 4, key: 'fri', label: 'Friday', short: 'Fri'},
  {index: 5, key: 'sat', label: 'Saturday', short: 'Sat'},
  {index: 6, key: 'sun', label: 'Sunday', short: 'Sun'}
];

export const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'America/Argentina/Buenos_Aires',
  'Europe/London',
  'Europe/Lisbon',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Europe/Moscow',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney'
];

export const NO_ACTIVITY_DAYS_OPTIONS = [7, 14, 21, 28];

export const AWAY_SCHEDULE_TYPES = [
  {value: 'always', label: 'Always send'},
  {value: 'outsideWorkingHours', label: 'Outside business hours'},
  {value: 'custom', label: 'Custom schedule'}
];

export function detectLocalTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch{
    return 'UTC';
  }
}

export function getTimezoneOptions(selectedTimezone) {
  const local = detectLocalTimezone();
  const seen = new Set();
  const list = [];
  for(const tz of [selectedTimezone, local, ...COMMON_TIMEZONES]) {
    if(tz && !seen.has(tz)) {
      seen.add(tz);
      list.push(tz);
    }
  }
  return list;
}

export function minutesToTimeString(totalMinutes) {
  const clamped = Math.max(0, Math.min(ONE_DAY_MINUTES - 1, Math.floor(Number(totalMinutes) || 0)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function timeStringToMinutes(value, fallback = 0) {
  if(typeof value !== 'string') return fallback;
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if(!match) return fallback;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if(hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return fallback;
  return hours * 60 + minutes;
}

export function createDefaultWeekDays() {
  return BUSINESS_WEEKDAYS.map((day) => ({
    dayIndex: day.index,
    key: day.key,
    label: day.label,
    short: day.short,
    enabled: day.index < 5,
    intervals: [{start: '09:00', end: '17:00'}]
  }));
}

export function createFullWeekDays() {
  return BUSINESS_WEEKDAYS.map((day) => ({
    dayIndex: day.index,
    key: day.key,
    label: day.label,
    short: day.short,
    enabled: true,
    intervals: [{start: '00:00', end: '23:59'}]
  }));
}

export function workHoursToDaysModel(workHours) {
  const timezoneId = workHours?.timezone_id || workHours?.timezoneId || detectLocalTimezone();
  const rawWeekly = workHours?.weekly_open || workHours?.weeklyOpen;
  if(!workHours || !Array.isArray(rawWeekly) || !rawWeekly.length) {
    return {
      enabled: false,
      timezoneId,
      days: createDefaultWeekDays()
    };
  }

  const perDay = BUSINESS_WEEKDAYS.map((day) => ({
    dayIndex: day.index,
    key: day.key,
    label: day.label,
    short: day.short,
    enabled: false,
    intervals: []
  }));

  for(const period of rawWeekly) {
    const startMinute = Number(period.start_minute ?? period.startMinute ?? 0);
    const endMinute = Number(period.end_minute ?? period.endMinute ?? 0);
    if(!Number.isFinite(startMinute) || !Number.isFinite(endMinute) || endMinute < startMinute) {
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
  }

  for(const day of perDay) {
    if(!day.intervals.length) {
      day.intervals.push({start: '09:00', end: '17:00'});
    }
  }

  return {
    enabled: true,
    timezoneId,
    days: perDay
  };
}

export function daysModelToWorkHours({enabled, timezoneId, days}) {
  if(!enabled) {
    return undefined;
  }

  const weeklyOpen = [];
  for(const day of days || []) {
    if(!day.enabled) continue;
    const dayOffset = day.dayIndex * ONE_DAY_MINUTES;
    for(const interval of day.intervals || []) {
      const startLocal = timeStringToMinutes(interval.start, 540);
      let endLocal = timeStringToMinutes(interval.end, 1020);
      if(endLocal <= startLocal) {
        endLocal = Math.min(ONE_DAY_MINUTES - 1, startLocal + 60);
      }
      const startMinute = dayOffset + startLocal;
      const endMinute = Math.min(ONE_WEEK_MINUTES - 1, dayOffset + endLocal);
      weeklyOpen.push({startMinute, endMinute});
    }
  }

  if(!weeklyOpen.length) {
    return undefined;
  }

  weeklyOpen.sort((a, b) => a.startMinute - b.startMinute);
  return {
    timezoneId: timezoneId || detectLocalTimezone(),
    weeklyOpen
  };
}

export function formatWorkHoursSummary(workHours) {
  const rawWeekly = workHours?.weekly_open || workHours?.weeklyOpen;
  if(!workHours || !Array.isArray(rawWeekly) || !rawWeekly.length) {
    return '';
  }
  const openDays = new Set();
  let totalMinutes = 0;
  for(const period of rawWeekly) {
    const startMinute = Number(period.start_minute ?? period.startMinute ?? 0);
    const endMinute = Number(period.end_minute ?? period.endMinute ?? 0);
    openDays.add(Math.floor((startMinute / ONE_DAY_MINUTES) % 7));
    totalMinutes += Math.max(0, endMinute - startMinute + 1);
  }
  if(totalMinutes >= ONE_WEEK_MINUTES - 7) {
    return '24/7';
  }
  return `${openDays.size}/7 days`;
}

import backend from '@backend';
import {BusinessScheduleKind} from '@backend/model';

export function parseLocationForm(location) {
  const coords = location?.coordinates || location?.geoPoint || (
    location?.geo_point && !backend.model.media.isGeoEmpty(location.geo_point) ? location.geo_point : undefined
  );
  const lat = coords?.latitude ?? coords?.lat;
  const lng = coords?.longitude ?? coords?.long;
  return {
    address: location?.address || '',
    latitude: lat !== undefined && lat !== null ? String(lat) : '',
    longitude: lng !== undefined && lng !== null ? String(lng) : ''
  };
}

export function validateAndBuildLocation({address, latitude, longitude}) {
  const trimmedAddress = String(address || '').trim();
  const latStr = String(latitude ?? '').trim();
  const lngStr = String(longitude ?? '').trim();
  const hasLat = latStr.length > 0;
  const hasLng = lngStr.length > 0;

  if(!trimmedAddress && !hasLat && !hasLng) {
    return {valid: true, payload: undefined};
  }

  if(hasLat !== hasLng) {
    return {valid: false, errorKey: 'ChatLocationInvalid'};
  }

  if(hasLat && hasLng) {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if(!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return {valid: false, errorKey: 'ChatLocationInvalid'};
    }
    return {
      valid: true,
      payload: {
        address: trimmedAddress,
        coordinates: {latitude: lat, longitude: lng}
      }
    };
  }

  return {
    valid: true,
    payload: {address: trimmedAddress}
  };
}

export function normalizeQuickRepliesResult(result) {
  const replies = Array.isArray(result) ?
    result :
    (Array.isArray(result?.quick_replies) ? result.quick_replies : []);
  const messagesById = new Map();
  if(Array.isArray(result?.messages)) {
    for(const msg of result.messages) {
      if(msg?.id !== undefined) {
        messagesById.set(msg.id, msg);
      }
    }
  }
  return {replies: replies.slice(), messagesById};
}

export function normalizeShortcutName(value) {
  return String(value || '')
  .trim()
  .replace(/^\/+/, '')
  .replace(/\s+/g, '_')
  .slice(0, 32);
}

export function getQuickReplyPreviewText(reply, messagesById) {
  if(!reply) return '';
  const topMsg = messagesById?.get?.(reply.top_message);
  if(topMsg?.message) return topMsg.message;
  if(reply.message) return reply.message;
  const count = Number(reply.count || 0);
  return count ? `${count} ${count === 1 ? 'message' : 'messages'}` : '';
}

export function reorderShortcutIds(replies, index, delta) {
  const nextIndex = index + delta;
  if(index < 0 || nextIndex < 0 || index >= replies.length || nextIndex >= replies.length) {
    return null;
  }
  const copy = replies.slice();
  const [moved] = copy.splice(index, 1);
  copy.splice(nextIndex, 0, moved);
  return copy.map((item) => item.shortcut_id);
}

export function normalizeBusinessChatLinksResult(result) {
  if(Array.isArray(result)) return result.slice();
  if(Array.isArray(result?.links)) return result.links.slice();
  return [];
}

export function extractChatLinkSlug(rawLink) {
  const value = String(rawLink || '').trim();
  if(!value) return '';
  const match = value.match(/(?:https?:\/\/)?(?:www\.)?(?:t|telegram)\.me\/m\/([^/?#]+)/i);
  if(match) return match[1];
  const parts = value.split('/').filter(Boolean);
  return parts[parts.length - 1] || value;
}

export function formatChatLinkUrl(rawLink) {
  const value = String(rawLink || '').trim();
  if(!value) return '';
  if(/^https?:\/\//i.test(value)) return value;
  if(/^(?:t|telegram)\.me\//i.test(value)) return `https://${value}`;
  return `https://t.me/m/${extractChatLinkSlug(value)}`;
}

export function parseBusinessRecipients(recipients) {
  return {
    excludeSelected: !!(backend.model.peer.isBusinessRecipientsExcludeSelected(recipients) || (recipients?.excludeSelected ?? recipients?.exclude_selected ?? true)),
    existingChats: !!(backend.model.peer.isBusinessRecipientsExistingChats(recipients) || recipients?.existingChats || recipients?.existing_chats),
    newChats: !!(backend.model.peer.isBusinessRecipientsNewChats(recipients) || (recipients?.newChats ?? recipients?.new_chats ?? true)),
    contacts: !!(backend.model.peer.isBusinessRecipientsContacts(recipients) || recipients?.contacts),
    nonContacts: !!(backend.model.peer.isBusinessRecipientsNonContacts(recipients) || recipients?.nonContacts || recipients?.non_contacts),
    users: Array.isArray(recipients?.users) ? recipients.users.slice() : []
  };
}

export function buildBusinessRecipients(state) {
  return {
    excludeSelected: !!state.excludeSelected,
    existingChats: !!state.existingChats,
    newChats: !!state.newChats,
    contacts: !!state.contacts,
    nonContacts: !!state.nonContacts,
    users: Array.isArray(state.users) ? state.users.slice() : []
  };
}

export function unixToDateTimeLocal(timestampSec) {
  if(!timestampSec) return '';
  const date = new Date(Number(timestampSec) * 1000);
  if(Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function dateTimeLocalToUnix(value) {
  if(!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : 0;
}

export function parseGreetingMessage(greeting) {
  if(!greeting) {
    return {
      enabled: false,
      shortcutId: '',
      noActivityDays: 7,
      recipients: parseBusinessRecipients({newChats: true, excludeSelected: false})
    };
  }
  return {
    enabled: true,
    shortcutId: String(greeting.shortcut_id ?? greeting.shortcutId ?? ''),
    noActivityDays: Number(greeting.no_activity_days ?? greeting.noActivityDays ?? 7) || 7,
    recipients: parseBusinessRecipients(greeting.recipients)
  };
}

export function buildGreetingMessage(state) {
  if(!state.enabled) return undefined;
  const shortcutId = Number(state.shortcutId);
  if(!Number.isFinite(shortcutId) || shortcutId <= 0) return null;
  return {
    shortcutId,
    noActivityDays: Number(state.noActivityDays) || 7,
    recipients: buildBusinessRecipients(state.recipients)
  };
}

export function parseAwayMessage(away) {
  const defaultStart = Math.floor(Date.now() / 1000);
  const defaultEnd = defaultStart + 86400;
  if(!away) {
    return {
      enabled: false,
      shortcutId: '',
      offlineOnly: false,
      scheduleType: 'always',
      startDate: unixToDateTimeLocal(defaultStart),
      endDate: unixToDateTimeLocal(defaultEnd),
      recipients: parseBusinessRecipients({existingChats: true, excludeSelected: false})
    };
  }
  const schedule = away.schedule;
  const scheduleKind = backend.model.peer.businessScheduleKind(schedule);
  let scheduleType = 'always';
  let startDate = unixToDateTimeLocal(defaultStart);
  let endDate = unixToDateTimeLocal(defaultEnd);
  if(scheduleKind === BusinessScheduleKind.OUTSIDE_WORK_HOURS || schedule?.type === 'outsideWorkingHours') {
    scheduleType = 'outsideWorkingHours';
  } else if(scheduleKind === BusinessScheduleKind.CUSTOM || schedule?.type === 'custom') {
    scheduleType = 'custom';
    startDate = unixToDateTimeLocal(schedule.start_date ?? schedule.startDate ?? defaultStart);
    endDate = unixToDateTimeLocal(schedule.end_date ?? schedule.endDate ?? defaultEnd);
  }
  return {
    enabled: true,
    shortcutId: String(away.shortcut_id ?? away.shortcutId ?? ''),
    offlineOnly: !!(backend.model.peer.isBusinessAwayOfflineOnly(away) || away.offlineOnly || away.offline_only),
    scheduleType,
    startDate,
    endDate,
    recipients: parseBusinessRecipients(away.recipients)
  };
}

export function buildAwayMessage(state) {
  if(!state.enabled) return undefined;
  const shortcutId = Number(state.shortcutId);
  if(!Number.isFinite(shortcutId) || shortcutId <= 0) return null;
  const schedule = state.scheduleType === 'custom' ? {
    type: 'custom',
    startDate: dateTimeLocalToUnix(state.startDate),
    endDate: dateTimeLocalToUnix(state.endDate)
  } : {
    type: state.scheduleType || 'always'
  };
  return {
    shortcutId,
    offlineOnly: !!state.offlineOnly,
    schedule,
    recipients: buildBusinessRecipients(state.recipients)
  };
}

export function formatBusinessOverview(fullUser, {quickReplies = [], chatLinks = [], connectedBot} = {}) {
  const hoursSummary = formatWorkHoursSummary(fullUser?.business_work_hours);
  const locationSummary = fullUser?.business_location?.address || '';
  const quickRepliesSummary = quickReplies.length ? String(quickReplies.length) : '';
  const hasGreeting = !!fullUser?.business_greeting_message;
  const hasAway = !!fullUser?.business_away_message;
  let messagesSummary = '';
  if(hasGreeting && hasAway) messagesSummary = '2 active';
  else if(hasGreeting) messagesSummary = 'Greeting';
  else if(hasAway) messagesSummary = 'Away';
  const chatLinksSummary = chatLinks.length ? String(chatLinks.length) : '';
  const chatbotsSummary = connectedBot ? 'On' : '';
  return {
    hours: hoursSummary,
    location: locationSummary,
    quickReplies: quickRepliesSummary,
    messages: messagesSummary,
    chatLinks: chatLinksSummary,
    chatbots: chatbotsSummary
  };
}
