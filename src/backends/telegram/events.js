import {connectionState} from './connection';
import {fromParticipantUpdate} from './participants';
import {BACKEND_EVENTS} from '../../backend/contract/events';
import {
  addTelegramRootScopeListener,
  getTelegramRootScope,
  removeTelegramRootScopeListener
} from './transport';
import {freezeForDev} from './devFreeze';
import {toNeutralQuickReply} from './services/business';
import {NOTIFY_PEER_SCOPE_MAP} from './model/notification';
import telegramPeerModel from './model/peer';

export const TELEGRAM_EVENT_MAP = Object.freeze({
  [BACKEND_EVENTS.ACCOUNT_LOGGED_IN]: 'account_logged_in',
  [BACKEND_EVENTS.APP_STATE_CACHE_UPDATE]: 'app_state_cache_update',
  [BACKEND_EVENTS.ATTACH_MENU_BOT]: 'attach_menu_bot',
  [BACKEND_EVENTS.AUTO_DELETE_PERIOD_UPDATE]: 'auto_delete_period_update',
  [BACKEND_EVENTS.BOT_CONNECTION_REVIEWS_UPDATE]: 'bot_connection_reviews_update',
  [BACKEND_EVENTS.BOTFORUM_PENDING_TOPIC_CREATED]: 'botforum_pending_topic_created',
  [BACKEND_EVENTS.BUSINESS_CHAT_LINKS_UPDATE]: 'business_chat_links_update',
  [BACKEND_EVENTS.BUSINESS_SETTINGS_UPDATE]: 'business_settings_update',
  [BACKEND_EVENTS.CALL_SIGNALING]: 'call_signaling',
  [BACKEND_EVENTS.CALL_UPDATE]: 'call_update',
  [BACKEND_EVENTS.CHANNEL_UPDATE]: 'channel_update',
  [BACKEND_EVENTS.CHAT_AUTOMATION_UPDATE]: 'chat_automation_update',
  [BACKEND_EVENTS.CHAT_FULL_UPDATE]: 'chat_full_update',
  [BACKEND_EVENTS.CHAT_PARTICIPANT]: 'chat_participant',
  [BACKEND_EVENTS.CHAT_REQUESTS]: 'chat_requests',
  [BACKEND_EVENTS.CHAT_UPDATE]: 'chat_update',
  [BACKEND_EVENTS.CONNECTION_STATUS_CHANGE]: 'connection_status_change',
  [BACKEND_EVENTS.CONTACTS_UPDATE]: 'contacts_update',
  [BACKEND_EVENTS.DIALOG_DRAFT]: 'dialog_draft',
  [BACKEND_EVENTS.DIALOG_DROP]: 'dialog_drop',
  [BACKEND_EVENTS.DIALOG_FLUSH]: 'dialog_flush',
  [BACKEND_EVENTS.DIALOG_MIGRATE]: 'dialog_migrate',
  [BACKEND_EVENTS.DIALOG_NOTIFY_SETTINGS]: 'dialog_notify_settings',
  [BACKEND_EVENTS.DIALOG_UNREAD]: 'dialog_unread',
  [BACKEND_EVENTS.DIALOGS_MULTIUPDATE]: 'dialogs_multiupdate',
  [BACKEND_EVENTS.DOCUMENT_DOWNLOADED]: 'document_downloaded',
  [BACKEND_EVENTS.DOCUMENT_DOWNLOADING]: 'document_downloading',
  [BACKEND_EVENTS.DOWNLOAD_PROGRESS]: 'download_progress',
  [BACKEND_EVENTS.DRAFT_UPDATED]: 'draft_updated',
  [BACKEND_EVENTS.EMOJI_RECENT]: 'emoji_recent',
  [BACKEND_EVENTS.EMOJI_STATUS_CHANGE]: 'emoji_status_change',
  [BACKEND_EVENTS.EMOJI_VARIANT]: 'emoji_variant',
  [BACKEND_EVENTS.EPHEMERAL_HISTORY_APPEND]: 'ephemeral_history_append',
  [BACKEND_EVENTS.EPHEMERAL_HISTORY_DELETE]: 'ephemeral_history_delete',
  [BACKEND_EVENTS.EPHEMERAL_HISTORY_EDIT]: 'ephemeral_history_edit',
  [BACKEND_EVENTS.EPHEMERAL_SEND_BLOCKED]: 'ephemeral_send_blocked',
  [BACKEND_EVENTS.EPHEMERAL_SEND_ERROR]: 'ephemeral_send_error',
  [BACKEND_EVENTS.FILE_SPEED_LIMITED]: 'file_speed_limited',
  [BACKEND_EVENTS.FILTER_DELETE]: 'filter_delete',
  [BACKEND_EVENTS.FILTER_JOINED]: 'filter_joined',
  [BACKEND_EVENTS.FILTER_NEW]: 'filter_new',
  [BACKEND_EVENTS.FILTER_ORDER]: 'filter_order',
  [BACKEND_EVENTS.FILTER_UPDATE]: 'filter_update',
  [BACKEND_EVENTS.FOLDER_UNREAD]: 'folder_unread',
  [BACKEND_EVENTS.FORUM_TOPIC_DELETED]: 'forum_topic_deleted',
  [BACKEND_EVENTS.FORUM_TOPIC_EDIT]: 'forum_topic_edit',
  [BACKEND_EVENTS.FULFILL_REPAID_MESSAGE]: 'fulfill_repaid_message',
  [BACKEND_EVENTS.GIF_UPDATED]: 'gif_updated',
  [BACKEND_EVENTS.GIFS_UPDATED]: 'gifs_updated',
  [BACKEND_EVENTS.GLOBAL_PRIVACY_UPDATE]: 'global_privacy_update',
  [BACKEND_EVENTS.GROUP_CALL_MESSAGE]: 'group_call_message',
  [BACKEND_EVENTS.GROUP_CALL_MESSAGES_DELETED]: 'group_call_messages_deleted',
  [BACKEND_EVENTS.GROUP_CALL_PARTICIPANT]: 'group_call_participant',
  [BACKEND_EVENTS.GROUP_CALL_UPDATE]: 'group_call_update',
  [BACKEND_EVENTS.GROUPED_EDIT]: 'grouped_edit',
  [BACKEND_EVENTS.HISTORY_APPEND]: 'history_append',
  [BACKEND_EVENTS.HISTORY_DELETE]: 'history_delete',
  [BACKEND_EVENTS.HISTORY_DELETE_KEY]: 'history_delete_key',
  [BACKEND_EVENTS.HISTORY_EDIT]: 'history_edit',
  [BACKEND_EVENTS.HISTORY_MULTIAPPEND]: 'history_multiappend',
  [BACKEND_EVENTS.HISTORY_RELOAD]: 'history_reload',
  [BACKEND_EVENTS.HISTORY_REPLY_MARKUP]: 'history_reply_markup',
  [BACKEND_EVENTS.HISTORY_UPDATE]: 'history_update',
  [BACKEND_EVENTS.INSUFFICIENT_STARS_FOR_MESSAGE]: 'insufficent_stars_for_message',
  [BACKEND_EVENTS.JOIN_CHAT_WEBVIEW_DECISION]: 'join_chat_webview_decision',
  [BACKEND_EVENTS.LANGPACK_UPDATE]: 'langpack_update',
  [BACKEND_EVENTS.LANGPACK_UPDATE_TOO_LONG]: 'langpack_update_too_long',
  [BACKEND_EVENTS.LOCAL_HISTORY_CLEARED]: 'ugram_history_cleared',
  [BACKEND_EVENTS.LOCAL_HISTORY_UPDATED]: 'ugram_history_updated',
  [BACKEND_EVENTS.OUTBOX_UPDATED]: 'ugram_outbox_updated',
  [BACKEND_EVENTS.LOGGING_OUT]: 'logging_out',
  [BACKEND_EVENTS.MESSAGE_EDIT]: 'message_edit',
  [BACKEND_EVENTS.MESSAGE_ERROR]: 'message_error',
  [BACKEND_EVENTS.MESSAGE_SENT]: 'message_sent',
  [BACKEND_EVENTS.MESSAGE_UPLOAD_FINISHED]: 'message_upload_finished',
  [BACKEND_EVENTS.MESSAGE_TRANSCRIBED]: 'message_transcribed',
  [BACKEND_EVENTS.MESSAGES_DOWNLOADED]: 'messages_downloaded',
  [BACKEND_EVENTS.MESSAGES_MEDIA_READ]: 'messages_media_read',
  [BACKEND_EVENTS.MESSAGES_REACTIONS]: 'messages_reactions',
  [BACKEND_EVENTS.MESSAGES_VIEWS]: 'messages_views',
  [BACKEND_EVENTS.MONOFORUM_DIALOGS_DROP]: 'monoforum_dialogs_drop',
  [BACKEND_EVENTS.MONOFORUM_DIALOGS_UPDATE]: 'monoforum_dialogs_update',
  [BACKEND_EVENTS.MONOFORUM_DRAFT_UPDATE]: 'monoforum_draft_update',
  [BACKEND_EVENTS.NOTIFICATION_CANCEL]: 'notification_cancel',
  [BACKEND_EVENTS.NOTIFICATION_CANCEL_UP_TO]: 'notification_cancel_up_to',
  [BACKEND_EVENTS.NOTIFICATION_RESET]: 'notification_reset',
  [BACKEND_EVENTS.NOTIFY_PEER_TYPE_SETTINGS]: 'notify_peer_type_settings',
  [BACKEND_EVENTS.NOTIFY_SETTINGS]: 'notify_settings',
  [BACKEND_EVENTS.PAYMENT_SENT]: 'payment_sent',
  [BACKEND_EVENTS.PEER_BLOCK]: 'peer_block',
  [BACKEND_EVENTS.PEER_CACHE_UPDATE]: 'peer_cache_update',
  [BACKEND_EVENTS.PEER_DELETED]: 'peer_deleted',
  [BACKEND_EVENTS.PEER_FULL_UPDATE]: 'peer_full_update',
  [BACKEND_EVENTS.PEER_PINNED_HIDDEN]: 'peer_pinned_hidden',
  [BACKEND_EVENTS.PEER_PINNED_MESSAGES]: 'peer_pinned_messages',
  [BACKEND_EVENTS.PEER_SETTINGS]: 'peer_settings',
  [BACKEND_EVENTS.PEER_TITLE_EDIT]: 'peer_title_edit',
  [BACKEND_EVENTS.PEER_TYPINGS]: 'peer_typings',
  [BACKEND_EVENTS.PINNED_STARGIFTS]: 'pinned_stargifts',
  [BACKEND_EVENTS.POLL_UPDATE]: 'poll_update',
  [BACKEND_EVENTS.POLL_VOTE_RESTRICTION]: 'poll_vote_restriction',
  [BACKEND_EVENTS.PREMIUM_TOGGLE]: 'premium_toggle',
  [BACKEND_EVENTS.PRIVACY_UPDATE]: 'privacy_update',
  [BACKEND_EVENTS.PROMO_DATA_UPDATE]: 'promo_data_update',
  [BACKEND_EVENTS.QUICK_REACTION]: 'quick_reaction',
  [BACKEND_EVENTS.QUICK_REPLIES_UPDATE]: 'quick_replies_update',
  [BACKEND_EVENTS.QUICK_REPLIES_INVALIDATED]: 'quick_replies_invalidated',
  [BACKEND_EVENTS.AVATAR_UPDATE]: 'avatar_update',
  [BACKEND_EVENTS.BOT_RECOMMENDATIONS_UPDATE]: 'bot_recommendations_update',
  [BACKEND_EVENTS.STICKER_SET_UPDATED]: 'sticker_set_updated',
  [BACKEND_EVENTS.STORY_ALBUMS_REORDERED]: 'story_albums_reordered',
  [BACKEND_EVENTS.REPLIES_SHORT_UPDATE]: 'replies_short_update',
  [BACKEND_EVENTS.REPLIES_UPDATED]: 'replies_updated',
  [BACKEND_EVENTS.SAVED_RINGTONES_UPDATE]: 'saved_ringtones_update',
  [BACKEND_EVENTS.SAVED_TAGS]: 'saved_tags',
  [BACKEND_EVENTS.SCHEDULED_DELETE]: 'scheduled_delete',
  [BACKEND_EVENTS.SCHEDULED_NEW]: 'scheduled_new',
  [BACKEND_EVENTS.SERVICE_NOTIFICATION]: 'service_notification',
  [BACKEND_EVENTS.SESSION_CONFIG_UPDATE]: 'session_config_update',
  [BACKEND_EVENTS.SETTINGS_UPDATED]: 'settings_updated',
  [BACKEND_EVENTS.SLOWMODE_QUEUE_UPDATE]: 'slowmode_queue_update',
  [BACKEND_EVENTS.STAR_GIFT_LIST_UPDATE]: 'star_gift_list_update',
  [BACKEND_EVENTS.STAR_GIFT_UPDATE]: 'star_gift_update',
  [BACKEND_EVENTS.STARS_BALANCE]: 'stars_balance',
  [BACKEND_EVENTS.STATE_CLEARED]: 'state_cleared',
  [BACKEND_EVENTS.STATE_SYNCHRONIZED]: 'state_synchronized',
  [BACKEND_EVENTS.STATE_SYNCHRONIZING]: 'state_synchronizing',
  [BACKEND_EVENTS.STICKER_UPDATED]: 'sticker_updated',
  [BACKEND_EVENTS.STICKERS_DELETED]: 'stickers_deleted',
  [BACKEND_EVENTS.STICKERS_INSTALLED]: 'stickers_installed',
  [BACKEND_EVENTS.STICKERS_ORDER]: 'stickers_order',
  [BACKEND_EVENTS.STICKERS_TOP]: 'stickers_top',
  [BACKEND_EVENTS.STICKERS_UPDATED]: 'stickers_updated',
  [BACKEND_EVENTS.PEER_STORIES]: 'peer_stories',
  [BACKEND_EVENTS.STORIES_DOWNLOADED]: 'stories_downloaded',
  [BACKEND_EVENTS.STORIES_POSITION]: 'stories_position',
  [BACKEND_EVENTS.STORIES_READ]: 'stories_read',
  [BACKEND_EVENTS.STORY_DELETED]: 'story_deleted',
  [BACKEND_EVENTS.STORY_NEW]: 'story_new',
  [BACKEND_EVENTS.STORY_UPDATE]: 'story_update',
  [BACKEND_EVENTS.TOGGLE_USING_PASSCODE]: 'toggle_using_passcode',
  [BACKEND_EVENTS.UNCONFIRMED_AUTHORIZATIONS_UPDATE]: 'unconfirmed_authorizations_update',
  [BACKEND_EVENTS.USER_AUTH]: 'user_auth',
  [BACKEND_EVENTS.USER_FULL_UPDATE]: 'user_full_update',
  [BACKEND_EVENTS.USER_UPDATE]: 'user_update',
  [BACKEND_EVENTS.WEB_VIEW_RESULT_SENT]: 'web_view_result_sent'
});

const EVENT_NAMES = new Set(Object.values(BACKEND_EVENTS));
const localListeners = new Map();
const EVENT_PAYLOAD_MAPPERS = Object.freeze({
  [BACKEND_EVENTS.CONNECTION_STATUS_CHANGE]: ({status}) => ({status: connectionState(status)}),
  [BACKEND_EVENTS.LANGPACK_UPDATE]: ({difference}) => difference,
  [BACKEND_EVENTS.LANGPACK_UPDATE_TOO_LONG]: ({lang_code}) => lang_code,
  [BACKEND_EVENTS.CHAT_PARTICIPANT]: fromParticipantUpdate,
  [BACKEND_EVENTS.QUICK_REPLIES_UPDATE]: (replies) => replies.map(toNeutralQuickReply),
  [BACKEND_EVENTS.NOTIFY_PEER_TYPE_SETTINGS]: ({key, settings}) => {
    if(!Object.hasOwn(NOTIFY_PEER_SCOPE_MAP, key)) {
      throw new Error(`Unknown notify peer type key: ${String(key)}`);
    }
    return {key: NOTIFY_PEER_SCOPE_MAP[key], settings};
  },
  [BACKEND_EVENTS.INSUFFICIENT_STARS_FOR_MESSAGE]: (payload) => {
    const apiCallParams = payload.invokeApiArgs?.[1];
    const peer = apiCallParams && ('peer' in apiCallParams ? apiCallParams.peer : 'to_peer' in apiCallParams ? apiCallParams.to_peer : undefined);
    const hasAllowPaidStars = !!(apiCallParams && 'allow_paid_stars' in apiCallParams);
    const myId = getTelegramRootScope()?.myId;
    return {
      requestId: payload.requestId,
      messageCount: payload.messageCount,
      reservedStars: payload.reservedStars,
      peerId: peer && hasAllowPaidStars ? telegramPeerModel.peerId(peer, myId) : undefined
    };
  }
});

export function emitTelegramEvent(neutralName, payload) {
  const set = localListeners.get(neutralName);
  if(!set) {
    return;
  }
  const mapper = EVENT_PAYLOAD_MAPPERS[neutralName];
  const mapped = mapper ? mapper(payload) : payload;
  const delivered = import.meta.env.PROD ? mapped : freezeForDev(mapped);
  for(const entry of [...set]) {
    if(entry.once) {
      set.delete(entry);
    }
    entry.listener(delivered);
  }
}

export function createTelegramEvents() {
  const wrappedListeners = new Map();
  const wrapListener = (name, listener) => {
    const mapper = EVENT_PAYLOAD_MAPPERS[name];
    if(!mapper && (import.meta.env.PROD || typeof listener !== 'function')) {
      return listener;
    }
    let map = wrappedListeners.get(name);
    if(!map) {
      wrappedListeners.set(name, map = new WeakMap());
    }
    let wrapped = map.get(listener);
    if(!wrapped) {
      wrapped = (payload) => {
        const nextPayload = mapper ? mapper(payload) : payload;
        return listener(import.meta.env.PROD ? nextPayload : freezeForDev(nextPayload));
      };
      map.set(listener, wrapped);
    }
    return wrapped;
  };

  const addEventListener = (name, listener, options) => {
    if(!EVENT_NAMES.has(name)) {
      throw new Error(`Unknown backend event: ${name}`);
    }

    const rawName = TELEGRAM_EVENT_MAP[name];
    if(rawName) {
      addTelegramRootScopeListener(rawName, wrapListener(name, listener), options);
      return;
    }
    let set = localListeners.get(name);
    if(!set) {
      localListeners.set(name, set = new Set());
    }
    set.add({listener, once: Boolean(options?.once)});
  };

  const removeEventListener = (name, listener, options) => {
    const rawName = TELEGRAM_EVENT_MAP[name];
    if(rawName) {
      const target = wrappedListeners.get(name)?.get(listener) || listener;
      removeTelegramRootScopeListener(rawName, target, options);
      return;
    }
    const set = localListeners.get(name);
    if(!set) {
      return;
    }
    for(const entry of set) {
      if(entry.listener === listener) {
        set.delete(entry);
      }
    }
  };

  return {
    on(name, listener, options) {
      addEventListener(name, listener, options);
      let active = true;
      return () => {
        if(!active) {
          return;
        }
        active = false;
        removeEventListener(name, listener, options);
      };
    }
  };
}
