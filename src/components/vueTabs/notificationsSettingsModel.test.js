import { applyNotificationDraft, applyNotificationSound, applyReactionsDraft, applyStoriesDraft, createNotificationDraft, createStoriesDraft, getNotificationSound, hasNotificationDraftChanged, isSameNotificationSound, reactionNotificationsFromValue } from '@components/vueTabs/notificationsSettingsModel';
describe('notificationsSettingsModel', () => {
    it('preserves notification mute, story, and reaction settings', () => {
        const notifySettings = {
            _: 'peerNotifySettings',
            show_previews: true,
            other_sound: { _: 'notificationSoundDefault' }
        };
        const draft = createNotificationDraft(notifySettings, true);
        expect(draft).toEqual({ enabled: false, showPreviews: true });
        expect(hasNotificationDraftChanged(notifySettings, draft, true)).toBe(false);
        const nextNotifySettings = applyNotificationDraft(notifySettings, { enabled: true, showPreviews: false });
        expect(nextNotifySettings).toMatchObject({
            _: 'inputPeerNotifySettings',
            mute_until: 0,
            show_previews: false,
            other_sound: { _: 'notificationSoundDefault' }
        });
        const storySettings = { _: 'peerNotifySettings' };
        const storyDraft = createStoriesDraft(storySettings);
        expect(storyDraft).toEqual({ enabled: false, important: true, showSender: true });
        expect(applyStoriesDraft(storySettings, Object.assign(Object.assign({}, storyDraft), { important: false }))).toMatchObject({
            _: 'inputPeerNotifySettings',
            stories_muted: true
        });
        expect(applyStoriesDraft(storySettings, Object.assign(Object.assign({}, storyDraft), { enabled: true }))).toMatchObject({
            _: 'inputPeerNotifySettings',
            stories_muted: false
        });
        const reactionSettings = {
            _: 'reactionsNotifySettings',
            sound: { _: 'notificationSoundDefault' },
            show_previews: false,
            poll_votes_notify_from: { _: 'reactionNotificationsFromAll' }
        };
        const nextReactions = applyReactionsDraft(reactionSettings, 'contacts', 'off', true);
        expect(reactionNotificationsFromValue(nextReactions.messages_notify_from)).toBe('contacts');
        expect(nextReactions.stories_notify_from).toBeUndefined();
        expect(nextReactions.poll_votes_notify_from).toEqual({ _: 'reactionNotificationsFromAll' });
        expect(nextReactions.sound).toEqual({ _: 'notificationSoundDefault' });
        expect(nextReactions.show_previews).toBe(true);
    });

    it('reads, compares, and applies notification sounds on peerNotifySettings', () => {
        const base = {
            _: 'peerNotifySettings',
            show_previews: true,
            other_sound: {_: 'notificationSoundDefault'}
        };
        expect(getNotificationSound(base)).toEqual({_: 'notificationSoundDefault'});
        expect(getNotificationSound({_: 'peerNotifySettings'})).toEqual({_: 'notificationSoundDefault'});

        const ringtone = {_: 'notificationSoundRingtone', id: '4242'};
        expect(isSameNotificationSound(getNotificationSound(base), ringtone)).toBe(false);
        const updated = applyNotificationSound(base, ringtone);
        expect(updated).toMatchObject({
            _: 'inputPeerNotifySettings',
            show_previews: true,
            sound: ringtone,
            other_sound: ringtone
        });
        expect(isSameNotificationSound(getNotificationSound(updated), ringtone)).toBe(true);
    });

    it('builds deep-equal notification and stories TL payloads with omitted optional keys and round-trips', () => {
        const base = {
            _: 'peerNotifySettings',
            show_previews: true,
            stories_muted: true,
            stories_hide_sender: true
        };
        const storiesNext = applyStoriesDraft(base, {
            enabled: false,
            important: true,
            showSender: true
        });
        expect(storiesNext).toStrictEqual({
            _: 'inputPeerNotifySettings',
            show_previews: true
        });
        expect('stories_muted' in storiesNext).toBe(false);
        expect('stories_hide_sender' in storiesNext).toBe(false);
        expect(createStoriesDraft(storiesNext)).toEqual({
            enabled: false,
            important: true,
            showSender: true
        });

        const notifyNext = applyNotificationDraft(base, {enabled: true, showPreviews: false});
        expect(notifyNext).toStrictEqual({
            _: 'inputPeerNotifySettings',
            mute_until: 0,
            show_previews: false,
            stories_muted: true,
            stories_hide_sender: true
        });
        expect(createNotificationDraft(notifyNext, false)).toEqual({
            enabled: true,
            showPreviews: false
        });
    });
});
