import { describe, expect, it } from 'vitest';
import { createDirectMessagesDraft, directMessagesDraftHasChanges, getDirectMessagesSaveValues } from '@components/vueTabs/directMessagesModel';
const channel = (overrides = {}) => (Object.assign({ _: 'channel', id: 10, title: 'Channel', pFlags: {} }, overrides));
describe('direct messages model', () => {
    it('derives enabled state and stars from the linked channel', () => {
        expect(createDirectMessagesDraft(channel({ send_paid_messages_stars: 25 }))).toEqual({
            enabled: true,
            stars: 25
        });
        expect(createDirectMessagesDraft()).toEqual({ enabled: false, stars: 0 });
    });
    it('only treats stars as a change while direct messages are enabled', () => {
        const initial = { enabled: false, stars: 0 };
        expect(directMessagesDraftHasChanges(initial, { enabled: false, stars: 25 })).toBe(false);
        expect(directMessagesDraftHasChanges(initial, { enabled: true, stars: 25 })).toBe(true);
    });
    it('clears the paid amount when saving disabled direct messages', () => {
        expect(getDirectMessagesSaveValues({ enabled: false, stars: 25 })).toEqual({
            stars: 0,
            enabled: false
        });
    });
});
