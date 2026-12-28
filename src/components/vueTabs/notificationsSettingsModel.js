import {MUTE_UNTIL} from '@appManagers/constants';
import {soundToKey} from '@components/vueTabs/ringtonesModel';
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
    const next = structuredClone(settings);
    next._ = 'inputPeerNotifySettings';
    next.mute_until = draft.enabled ? 0 : MUTE_UNTIL;
    next.show_previews = draft.showPreviews;
    return next;
}
export function getNotificationSound(settings) {
    return settings?.other_sound || settings?.sound || {_: 'notificationSoundDefault'};
}
export function isSameNotificationSound(left, right) {
    return soundToKey(left) === soundToKey(right);
}
export function applyNotificationSound(settings, sound) {
    const next = structuredClone(settings || {});
    next._ = 'inputPeerNotifySettings';
    const nextSound = sound || {_: 'notificationSoundDefault'};
    next.sound = nextSound;
    next.other_sound = nextSound;
    return next;
}
export function createStoriesDraft(settings) {
    return {
        enabled: settings.stories_muted === false,
        important: settings.stories_muted !== true,
        showSender: !settings.stories_hide_sender
    };
}
export function applyStoriesDraft(settings, draft) {
    const next = structuredClone(settings);
    next._ = 'inputPeerNotifySettings';
    const storiesMuted = draft.enabled ? false : (draft.important ? undefined : true);
    if (storiesMuted === undefined)
        delete next.stories_muted;
    else
        next.stories_muted = storiesMuted;
    if (draft.showSender)
        delete next.stories_hide_sender;
    else
        next.stories_hide_sender = true;
    return next;
}
export function reactionNotificationsFromValue(from) {
    if (!from)
        return 'off';
    return from._ === 'reactionNotificationsFromAll' ? 'all' : 'contacts';
}
export function reactionNotificationsFromType(value) {
    if (value === 'all')
        return { _: 'reactionNotificationsFromAll' };
    return { _: 'reactionNotificationsFromContacts' };
}
export function optionalReactionNotificationsFrom(value) {
    return value === 'off' ? undefined : reactionNotificationsFromType(value);
}
export function applyReactionsDraft(settings, messages, stories, showPreviews) {
    return {
        _: 'reactionsNotifySettings',
        sound: settings.sound,
        show_previews: showPreviews,
        messages_notify_from: optionalReactionNotificationsFrom(messages),
        stories_notify_from: optionalReactionNotificationsFrom(stories),
        poll_votes_notify_from: settings.poll_votes_notify_from
    };
}
