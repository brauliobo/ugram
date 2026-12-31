const ALL_ACCOUNT_EVENTS = {
  ACCOUNT_LOGGED_IN: 'account_logged_in',
  BACKGROUND_CHANGE: 'background_change',
  LANGUAGE_CHANGE: 'language_change',
  LOGGING_OUT: 'logging_out',
  NOTIFICATION_CANCEL: 'notification_cancel',
  NOTIFICATION_CANCEL_UP_TO: 'notification_cancel_up_to',
  NOTIFICATION_COUNT_UPDATE: 'notification_count_update',
  SETTINGS_UPDATED: 'settings_updated',
  THEME_CHANGE: 'theme_change',
  THEME_CHANGED: 'theme_changed',
  TOGGLE_USING_PASSCODE: 'toggle_using_passcode'
};

const SAME_ACCOUNT_EVENTS = {
  CHOOSING_STICKER: 'choosing_sticker',
  JOIN_CONFERENCE: 'join_conference',
  LANGUAGE_APPLY: 'language_apply',
  MEDIA_PLAY: 'media_play',
  OPEN_COMMUNITY_FORUM: 'open_community_forum',
  RESIZING_LEFT_SIDEBAR: 'resizing_left_sidebar'
};

export const HOST_EVENTS = Object.freeze({...ALL_ACCOUNT_EVENTS, ...SAME_ACCOUNT_EVENTS});
export const HOST_EVENT_NAMES = Object.freeze(Object.values(HOST_EVENTS));
export const COMMON_EVENT_NAMES = new Set(Object.values(ALL_ACCOUNT_EVENTS));
