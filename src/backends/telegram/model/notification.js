import {NotificationSoundKind} from '@backend/model/kinds.js';
import {NotifyScopeKind} from '@backend/model/input.js';
import isMutedUtil from '@appManagers/utils/notify/isMuted';

export const NOTIFY_PEER_SCOPE_MAP = Object.freeze({
  notifyUsers: NotifyScopeKind.USERS,
  notifyChats: NotifyScopeKind.CHATS,
  notifyBroadcasts: NotifyScopeKind.BROADCASTS
});

const SOUND_KIND_MAP = Object.freeze({
  notificationSoundDefault: NotificationSoundKind.DEFAULT,
  notificationSoundNone: NotificationSoundKind.NONE,
  notificationSoundRingtone: NotificationSoundKind.RINGTONE,
  notificationSoundLocal: NotificationSoundKind.LOCAL
});

const STORY_REACTION = 'REACT_STORY';

export default Object.freeze({
  pushTarget: ({custom, loc_key}) => {
    if(loc_key?.startsWith(STORY_REACTION)) {
      return {ownStory: true, storyId: +(custom?.story_id || custom?.msg_id) || undefined};
    }
    if(!custom?.peerId) return;
    const peerId = custom.peerId.toPeerId();
    return custom.story_id ? {peerId, story: true} : {peerId, messageId: +custom.msg_id};
  },
  pushPayload: ({peerId, messageId = 0, storyId, ownStory}) => ({
    custom: {
      peerId: String(peerId),
      msg_id: String(messageId),
      ...(storyId === undefined ? {} : {story_id: String(storyId)})
    },
    loc_key: ownStory ? STORY_REACTION : '',
    description: '',
    loc_args: [],
    mute: '',
    random_id: 0,
    title: ''
  }),
  soundKind: (sound) => (sound && SOUND_KIND_MAP[sound._]) || NotificationSoundKind.UNKNOWN,
  isMuted: (settings) => !!isMutedUtil(settings),
  isNotifyPeer: (entity) => entity?._ === 'notifyPeer',
  isSavedRingtones: (entity) => entity?._ === 'account.savedRingtones',
  isReactionNotificationsFromAll: (entity) => entity?._ === 'reactionNotificationsFromAll',
  createSound: ({kind = NotificationSoundKind.DEFAULT, id} = {}) => {
    if(kind === NotificationSoundKind.NONE) return {_: 'notificationSoundNone'};
    if(kind === NotificationSoundKind.RINGTONE && id !== undefined && id !== null && id !== '') {
      return {_: 'notificationSoundRingtone', id};
    }
    return {_: 'notificationSoundDefault'};
  },
  createReactionNotifyFrom: (value) => (value === 'all' ?
    {_: 'reactionNotificationsFromAll'} :
    {_: 'reactionNotificationsFromContacts'}),
  createReactionsNotifySettings: ({sound, showPreviews, messagesNotifyFrom, storiesNotifyFrom, pollVotesNotifyFrom} = {}) => ({
    _: 'reactionsNotifySettings',
    sound,
    show_previews: showPreviews,
    messages_notify_from: messagesNotifyFrom,
    stories_notify_from: storiesNotifyFrom,
    poll_votes_notify_from: pollVotesNotifyFrom
  }),
  toPeerNotifySettings: (settings) => (settings ? {...settings, _: 'peerNotifySettings'} : {_: 'peerNotifySettings'}),
  toInputNotifySettings: (settings, patch = {}) => {
    const next = structuredClone(settings || {});
    next._ = 'inputPeerNotifySettings';
    if(patch.muteUntil !== undefined) next.mute_until = patch.muteUntil;
    if(patch.showPreviews !== undefined) next.show_previews = patch.showPreviews;
    if(patch.sound !== undefined) next.sound = patch.sound;
    if(patch.otherSound !== undefined) next.other_sound = patch.otherSound;
    if('storiesMuted' in patch) {
      if(patch.storiesMuted === undefined) delete next.stories_muted;
      else next.stories_muted = patch.storiesMuted;
    }
    if('storiesHideSender' in patch) {
      if(!patch.storiesHideSender) delete next.stories_hide_sender;
      else next.stories_hide_sender = true;
    }
    return next;
  },
  notifyScopeKind: (peer) => (peer?._ ? NOTIFY_PEER_SCOPE_MAP[peer._] : undefined),
  notifySettings: (update) => update?.notify_settings,
  mutedUntil: (settings) => settings?.mute_until,
  details: (settings) => settings && {
    showPreviews: settings.show_previews,
    storiesMuted: settings.stories_muted,
    storiesHideSender: settings.stories_hide_sender,
    otherSound: settings.other_sound
  },
  reactionDetails: (settings) => settings && {
    messagesFrom: settings.messages_notify_from,
    storiesFrom: settings.stories_notify_from,
    pollVotesFrom: settings.poll_votes_notify_from,
    showPreviews: settings.show_previews
  }
});
