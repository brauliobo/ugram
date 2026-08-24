import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {NULL_PEER_ID} from '@appManagers/constants';
import {
    routeInConversationSenderAvatar,
    tryOpenInConversationUserProfile
} from '@components/chat/userProfileRouting';

const userPeerId = {
    isUser: () => true
};
const nonUserPeerId = {
    isUser: () => false
};

describe('conversation user profile routing', () => {
    it('opens the existing profile surface from a desktop peer identity', () => {
        const openProfile = vi.fn();
        expect(tryOpenInConversationUserProfile({
            peerId: userPeerId,
            isMobile: false,
            isPeerIdentity: true,
            openProfile
        })).toBe(true);
        expect(openProfile).toHaveBeenCalledWith(userPeerId);
    });
    it.each([
        ['mobile', {isMobile: true}],
        ['group or channel', {peerId: nonUserPeerId}],
        ['message action link', {isPeerIdentity: false}]
    ])('keeps the existing conversation path for %s', (_name, overrides) => {
        const openProfile = vi.fn();
        expect(tryOpenInConversationUserProfile(Object.assign({peerId: userPeerId, isMobile: false, isPeerIdentity: true, openProfile}, overrides))).toBe(false);
        expect(openProfile).not.toHaveBeenCalled();
    });

    describe('message sender avatars', () => {
        const route = (overrides = {}) => {
            const callbacks = {
                openConversation: vi.fn(),
                openProfile: vi.fn(),
                showHiddenAccount: vi.fn()
            };
            const result = routeInConversationSenderAvatar(Object.assign({
                peerId: userPeerId,
                isMobile: false,
                ...callbacks
            }, overrides));
            return {callbacks, result};
        };

        it('opens a desktop user profile without navigating the conversation', () => {
            const {callbacks, result} = route();
            expect(result).toBe('profile');
            expect(callbacks.openProfile).toHaveBeenCalledWith(userPeerId);
            expect(callbacks.openConversation).not.toHaveBeenCalled();
            expect(callbacks.showHiddenAccount).not.toHaveBeenCalled();
        });

        it.each([
            ['mobile user', {isMobile: true, peerId: userPeerId}],
            ['channel sender', {isMobile: false, peerId: nonUserPeerId}]
        ])('preserves conversation navigation for a %s', (_name, overrides) => {
            const {callbacks, result} = route(overrides);
            expect(result).toBe('conversation');
            expect(callbacks.openConversation).toHaveBeenCalledWith(overrides.peerId);
            expect(callbacks.openProfile).not.toHaveBeenCalled();
            expect(callbacks.showHiddenAccount).not.toHaveBeenCalled();
        });

        it('preserves the hidden-account toast without opening or navigating', () => {
            const {callbacks, result} = route({peerId: NULL_PEER_ID});
            expect(result).toBe('hidden');
            expect(callbacks.showHiddenAccount).toHaveBeenCalledOnce();
            expect(callbacks.openProfile).not.toHaveBeenCalled();
            expect(callbacks.openConversation).not.toHaveBeenCalled();
        });
    });

    it('keeps profile routing out of sidebar dialog rows', () => {
        const source = readFileSync(resolve(process.cwd(), 'src/lib/appDialogsManager.js'), 'utf8');
        expect(source).not.toContain('tryOpenDialogUserProfile');
        expect(source).not.toContain('userProfilePopup');
    });
});
