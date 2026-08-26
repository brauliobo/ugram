import {getChatTypeChanges, hasChatTypeChanges, isJoinRequestVisible, needsLegacyGroupMigration, normalizeChatTypeUsername} from '@components/vueTabs/chatTypeModel';
const original = {
    visibility: 'private',
    username: '',
    joinToSend: false,
    joinRequest: false,
    noForwards: false
};
describe('chatTypeModel', () => {
    it('isolates visibility, approval, and forwarding changes', () => {
        const changes = getChatTypeChanges(Object.assign(Object.assign({}, original), { visibility: 'public', username: 'news', joinRequest: true, noForwards: true }), original);
        expect(changes).toEqual({ privacy: true, joinToSend: false, joinRequest: true, noForwards: true });
        expect(hasChatTypeChanges(Object.assign({}, original), original)).toBe(false);
        expect(hasChatTypeChanges(Object.assign(Object.assign({}, original), { joinToSend: true }), original)).toBe(true);
    });
    it('matches the join-request visibility rules', () => {
        expect(isJoinRequestVisible(true, undefined, 'private', false)).toBe(true);
        expect(isJoinRequestVisible(false, 12, 'public', false)).toBe(false);
        expect(isJoinRequestVisible(false, 12, 'public', true)).toBe(true);
        expect(isJoinRequestVisible(false, undefined, 'public', false)).toBe(true);
        expect(isJoinRequestVisible(false, undefined, 'private', false)).toBe(false);
    });
    it('normalizes the username input head', () => {
        expect(normalizeChatTypeUsername('t.me/news')).toBe('news');
        expect(normalizeChatTypeUsername('news')).toBe('news');
    });
    it('only requires migration for channel-backed settings on basic groups', () => {
        const chat = {_: 'chat'};
        expect(needsLegacyGroupMigration(chat, false, {privacy: true, joinToSend: false, joinRequest: false})).toBe(true);
        expect(needsLegacyGroupMigration(chat, false, {privacy: false, joinToSend: true, joinRequest: false})).toBe(true);
        expect(needsLegacyGroupMigration(chat, false, {privacy: false, joinToSend: false, joinRequest: true})).toBe(true);
        expect(needsLegacyGroupMigration(chat, false, {privacy: false, joinToSend: false, joinRequest: false})).toBe(false);
        expect(needsLegacyGroupMigration({_: 'channel'}, true, {privacy: true, joinToSend: false, joinRequest: false})).toBe(false);
    });
});
