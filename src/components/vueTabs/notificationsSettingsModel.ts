import type {
  InputNotifyPeer,
  InputPeerNotifySettings,
  PeerNotifySettings,
  ReactionNotificationsFrom,
  ReactionsNotifySettings
} from '@layer';
import {MUTE_UNTIL} from '@appManagers/constants';
import type {LangPackKey} from '@lib/langPack';

export type NotificationInputKey =
  | InputNotifyPeer.inputNotifyUsers['_']
  | InputNotifyPeer.inputNotifyChats['_']
  | InputNotifyPeer.inputNotifyBroadcasts['_'];

export const NOTIFICATION_SECTIONS = [
  {
    inputKey: 'inputNotifyUsers',
    name: 'NotificationsPrivateChats',
    typeText: 'NotificationsForPrivateChats'
  },
  {
    inputKey: 'inputNotifyChats',
    name: 'NotificationsGroups',
    typeText: 'NotificationsForGroups'
  },
  {
    inputKey: 'inputNotifyBroadcasts',
    name: 'NotificationsChannels',
    typeText: 'NotificationsForChannels'
  }
] as const satisfies ReadonlyArray<{
  inputKey: NotificationInputKey,
  name: LangPackKey,
  typeText: LangPackKey
}>;

export const NOTIFICATION_INPUT_KEYS = NOTIFICATION_SECTIONS.map(({inputKey}) => inputKey);

export type NotificationDraft = {
  enabled: boolean,
  showPreviews: boolean
};

export function createInputNotifyPeer(inputKey: NotificationInputKey): InputNotifyPeer {
  return {_: inputKey};
}

export function isNotificationInputKey(value: string): value is NotificationInputKey {
  return NOTIFICATION_INPUT_KEYS.includes(value as NotificationInputKey);
}

export function createNotificationDraft(settings: PeerNotifySettings, muted: boolean): NotificationDraft {
  return {
    enabled: !muted,
    showPreviews: !!settings.show_previews
  };
}

export function hasNotificationDraftChanged(
  settings: PeerNotifySettings,
  draft: NotificationDraft,
  muted: boolean
) {
  return (!draft.enabled) !== muted || draft.showPreviews !== !!settings.show_previews;
}

export function applyNotificationDraft(
  settings: PeerNotifySettings,
  draft: NotificationDraft
): InputPeerNotifySettings {
  const next = structuredClone(settings) as unknown as InputPeerNotifySettings;
  next._ = 'inputPeerNotifySettings';
  next.mute_until = draft.enabled ? 0 : MUTE_UNTIL;
  next.show_previews = draft.showPreviews;
  return next;
}

export type StoriesDraft = {
  enabled: boolean,
  important: boolean,
  showSender: boolean
};

export function createStoriesDraft(settings: PeerNotifySettings): StoriesDraft {
  return {
    enabled: settings.stories_muted === false,
    important: settings.stories_muted !== true,
    showSender: !settings.stories_hide_sender
  };
}

export function applyStoriesDraft(
  settings: PeerNotifySettings,
  draft: StoriesDraft
): InputPeerNotifySettings {
  const next = structuredClone(settings) as unknown as InputPeerNotifySettings;
  next._ = 'inputPeerNotifySettings';

  const storiesMuted = draft.enabled ? false : (draft.important ? undefined : true);
  if(storiesMuted === undefined) delete next.stories_muted;
  else next.stories_muted = storiesMuted;

  if(draft.showSender) delete next.stories_hide_sender;
  else next.stories_hide_sender = true;

  return next;
}

export type ReactionsFrom = 'off' | 'contacts' | 'all';

export function reactionNotificationsFromValue(from?: ReactionNotificationsFrom): ReactionsFrom {
  if(!from) return 'off';
  return from._ === 'reactionNotificationsFromAll' ? 'all' : 'contacts';
}

export function reactionNotificationsFromType(value: ReactionsFrom): ReactionNotificationsFrom {
  if(value === 'all') return {_: 'reactionNotificationsFromAll'};
  return {_: 'reactionNotificationsFromContacts'};
}

export function optionalReactionNotificationsFrom(value: ReactionsFrom): ReactionNotificationsFrom {
  return value === 'off' ? undefined : reactionNotificationsFromType(value);
}

export function applyReactionsDraft(
  settings: ReactionsNotifySettings,
  messages: ReactionsFrom,
  stories: ReactionsFrom,
  showPreviews: boolean
): ReactionsNotifySettings {
  return {
    _: 'reactionsNotifySettings',
    sound: settings.sound,
    show_previews: showPreviews,
    messages_notify_from: optionalReactionNotificationsFrom(messages),
    stories_notify_from: optionalReactionNotificationsFrom(stories),
    poll_votes_notify_from: settings.poll_votes_notify_from
  };
}
