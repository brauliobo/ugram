import EventListenerBase from '@helpers/eventListenerBase';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';

/**
 * Host events that reach every open tab; those in ACCOUNT_EVENT_SET only reach the tabs of the emitting account.
 * Single-tab UI-only events stay on src/ui/uiEvents.js.
 */
export const HOST_EVENTS = Object.freeze({
  ACCOUNT_LOGGED_IN: 'host:account_logged_in',
  BACKGROUND_CHANGE: 'host:background_change',
  CHOOSING_STICKER: 'host:choosing_sticker',
  JOIN_CONFERENCE: 'host:join_conference',
  LANGUAGE_CHANGE: 'host:language_change',
  LOGGING_OUT: 'host:logging_out',
  MEDIA_PLAY: 'host:media_play',
  NOTIFICATION_CANCEL: 'host:notification_cancel',
  NOTIFICATION_CANCEL_UP_TO: 'host:notification_cancel_up_to',
  NOTIFICATION_COUNT_UPDATE: 'host:notification_count_update',
  OPEN_COMMUNITY_FORUM: 'host:open_community_forum',
  RESIZING_LEFT_SIDEBAR: 'host:resizing_left_sidebar',
  SETTINGS_UPDATED: 'host:settings_updated',
  THEME_CHANGE: 'host:theme_change',
  THEME_CHANGED: 'host:theme_changed',
  TOGGLE_USING_PASSCODE: 'host:toggle_using_passcode'
});

export const HOST_EVENT_NAMES = Object.freeze(Object.values(HOST_EVENTS));

const HOST_EVENT_SET = new Set(HOST_EVENT_NAMES);
const ACCOUNT_EVENT_SET = new Set([
  HOST_EVENTS.CHOOSING_STICKER,
  HOST_EVENTS.JOIN_CONFERENCE,
  HOST_EVENTS.MEDIA_PLAY,
  HOST_EVENTS.OPEN_COMMUNITY_FORUM,
  HOST_EVENTS.RESIZING_LEFT_SIDEBAR
]);
const DEFAULT_CHANNEL_NAME = 'ugram-host-events';

function assertHostEvent(name) {
  if(!HOST_EVENT_SET.has(name)) {
    throw new Error(`Unknown host event "${name}"`);
  }
}

export function createHostEventsBus(options = {}) {
  const bus = new EventListenerBase();
  const getAccountNumber = options.getAccountNumber || getCurrentAccount;
  const channelName = options.channelName || DEFAULT_CHANNEL_NAME;
  let channel = null;

  if(typeof options.createChannel === 'function') {
    channel = options.createChannel(channelName);
  } else if(typeof BroadcastChannel === 'function') {
    try {
      channel = new BroadcastChannel(channelName);
    } catch{
      channel = null;
    }
  }

  const onMessage = (event) => {
    const data = event?.data;
    if(!data || typeof data.name !== 'string' || !HOST_EVENT_SET.has(data.name)) {
      return;
    }
    if(ACCOUNT_EVENT_SET.has(data.name) && data.accountNumber !== getAccountNumber()) {
      return;
    }
    const args = Array.isArray(data.args) ? data.args : [];
    bus.dispatchEvent(data.name, ...args);
  };

  if(channel) {
    channel.addEventListener('message', onMessage);
  }

  return {
    on(name, listener) {
      assertHostEvent(name);
      bus.addEventListener(name, listener);
      let active = true;
      return () => {
        if(!active) {
          return;
        }
        active = false;
        bus.removeEventListener(name, listener);
      };
    },
    emit(name, ...args) {
      assertHostEvent(name);
      bus.dispatchEvent(name, ...args);
      if(channel) {
        channel.postMessage({name, args, accountNumber: ACCOUNT_EVENT_SET.has(name) ? getAccountNumber() : undefined});
      }
    },
    emitLocal(name, ...args) {
      assertHostEvent(name);
      bus.dispatchEvent(name, ...args);
    },
    destroy() {
      if(channel) {
        channel.removeEventListener('message', onMessage);
        channel.close?.();
        channel = null;
      }
    }
  };
}

export const hostEvents = createHostEventsBus();
export default hostEvents;
