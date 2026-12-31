import {MUTE_UNTIL} from '@appManagers/constants';
import {soundToKey} from '@components/vueTabs/ringtonesModel';
import backend from '@backend';
import {NotificationSoundKind} from '@backend/model';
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
];
export const NOTIFICATION_INPUT_KEYS = NOTIFICATION_SECTIONS.map(({ inputKey }) => inputKey);
export function createInputNotifyPeer(inputKey) {
    return { _: inputKey };
}
export function isNotificationInputKey(value) {
    return NOTIFICATION_INPUT_KEYS.includes(value);
}
export function createNotificationDraft(settings, muted) {
    return {
        enabled: !muted,
        showPreviews: !!settings.show_previews
    };
}
export function hasNotificationDraftChanged(settings, draft, muted) {
    return (!draft.enabled) !== muted || draft.showPreviews !== !!settings.show_previews;
}
export function applyNotificationDraft(settings, draft) {
    return backend.model.notification.toInputNotifySettings(settings, {
        muteUntil: draft.enabled ? 0 : MUTE_UNTIL,
        showPreviews: draft.showPreviews
    });
}
export function getNotificationSound(settings) {
    return settings?.other_sound || settings?.sound || backend.model.notification.createSound({kind: NotificationSoundKind.DEFAULT});
}
export function isSameNotificationSound(left, right) {
    return soundToKey(left) === soundToKey(right);
}
export function applyNotificationSound(settings, sound) {
    const nextSound = sound || backend.model.notification.createSound({kind: NotificationSoundKind.DEFAULT});
    return backend.model.notification.toInputNotifySettings(settings, {
        sound: nextSound,
        otherSound: nextSound
    });
}
export function createStoriesDraft(settings) {
    return {
        enabled: settings.stories_muted === false,
        important: settings.stories_muted !== true,
        showSender: !settings.stories_hide_sender
    };
}
export function applyStoriesDraft(settings, draft) {
    const storiesMuted = draft.enabled ? false : (draft.important ? undefined : true);
    return backend.model.notification.toInputNotifySettings(settings, {
        storiesMuted,
        storiesHideSender: !draft.showSender
    });
}
export function reactionNotificationsFromValue(from) {
    if (!from)
        return 'off';
    return backend.model.notification.isReactionNotificationsFromAll(from) ? 'all' : 'contacts';
}
export function reactionNotificationsFromType(value) {
    return backend.model.notification.createReactionNotifyFrom(value);
}
export function optionalReactionNotificationsFrom(value) {
    return value === 'off' ? undefined : reactionNotificationsFromType(value);
}
export function applyReactionsDraft(settings, messages, stories, showPreviews) {
    return backend.model.notification.createReactionsNotifySettings({
        sound: settings.sound,
        showPreviews,
        messagesNotifyFrom: optionalReactionNotificationsFrom(messages),
        storiesNotifyFrom: optionalReactionNotificationsFrom(stories),
        pollVotesNotifyFrom: settings.poll_votes_notify_from
    });
}
