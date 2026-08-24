import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it, vi} from 'vitest';
import {NULL_PEER_ID} from '@appManagers/constants';
import {ScreenSize} from '@helpers/mediaSizes';
import '@helpers/peerIdPolyfill';
import {
    activateConversationSenderAvatarFromKeyboard,
    configureConversationSenderAvatar,
    ConversationUserProfilePresentation,
    getConversationUserProfilePresentation,
    routeConversationSenderAvatarTarget,
    routeInConversationSenderAvatar,
    tryOpenInConversationUserProfile
} from '@components/chat/userProfileRouting';

const userPeerId = (42).toPeerId();
const nonUserPeerId = (42).toPeerId(true);

describe('conversation user profile routing', () => {
    it.each([
        [ScreenSize.mobile, ConversationUserProfilePresentation.navigation],
        [ScreenSize.medium, ConversationUserProfilePresentation.navigation],
        [ScreenSize.large, ConversationUserProfilePresentation.modal]
    ])('maps screen class %s to %s presentation', (screenSize, expected) => {
        expect(getConversationUserProfilePresentation(screenSize)).toBe(expected);
    });

    it('opens the existing profile surface from a docked desktop peer identity', () => {
        const openProfile = vi.fn();
        expect(tryOpenInConversationUserProfile({
            peerId: userPeerId,
            presentation: ConversationUserProfilePresentation.modal,
            isPeerIdentity: true,
            openProfile
        })).toBe(true);
        expect(openProfile).toHaveBeenCalledWith(userPeerId);
    });

    it.each([
        ['mobile or tablet navigation', {presentation: ConversationUserProfilePresentation.navigation}],
        ['group or channel', {peerId: nonUserPeerId}],
        ['message action link', {isPeerIdentity: false}]
    ])('keeps the existing conversation path for %s', (_name, overrides) => {
        const openProfile = vi.fn();
        expect(tryOpenInConversationUserProfile({
            peerId: overrides.peerId || userPeerId,
            presentation: overrides.presentation || ConversationUserProfilePresentation.modal,
            isPeerIdentity: overrides.isPeerIdentity !== false,
            openProfile
        })).toBe(false);
        expect(openProfile).not.toHaveBeenCalled();
    });

    describe('message sender avatars', () => {
        const route = (overrides = {}) => {
            const callbacks = {
                openConversation: vi.fn(),
                openProfile: vi.fn(),
                showHiddenAccount: vi.fn()
            };
            const result = routeInConversationSenderAvatar({
                peerId: userPeerId,
                presentation: ConversationUserProfilePresentation.modal,
                ...callbacks,
                ...overrides
            });
            return {callbacks, result};
        };

        it('opens a desktop user profile without navigating the conversation', () => {
            const {callbacks, result} = route();
            expect(result).toBe('profile');
            expect(callbacks.openProfile).toHaveBeenCalledWith(userPeerId);
            expect(callbacks.openConversation).not.toHaveBeenCalled();
        });

        it.each([
            ['mobile or tablet user', {presentation: ConversationUserProfilePresentation.navigation, peerId: userPeerId}],
            ['channel sender', {peerId: nonUserPeerId}]
        ])('preserves conversation navigation for a %s', (_name, overrides) => {
            const {callbacks, result} = route(overrides);
            expect(result).toBe('conversation');
            expect(callbacks.openConversation).toHaveBeenCalledWith(overrides.peerId);
            expect(callbacks.openProfile).not.toHaveBeenCalled();
        });

        it('preserves the hidden-account toast without opening or navigating', () => {
            const {callbacks, result} = route({peerId: NULL_PEER_ID});
            expect(result).toBe('hidden');
            expect(callbacks.showHiddenAccount).toHaveBeenCalledOnce();
            expect(callbacks.openProfile).not.toHaveBeenCalled();
            expect(callbacks.openConversation).not.toHaveBeenCalled();
        });

        it('routes a delegated production avatar target', () => {
            const avatar = document.createElement('div');
            avatar.className = 'bubbles-group-avatar';
            avatar.dataset.peerId = userPeerId.toString();
            const child = document.createElement('span');
            avatar.append(child);
            const openProfile = vi.fn();

            expect(routeConversationSenderAvatarTarget({
                target: child,
                presentation: ConversationUserProfilePresentation.modal,
                openConversation: vi.fn(),
                openProfile,
                showHiddenAccount: vi.fn()
            })).toBe('profile');
            expect(openProfile).toHaveBeenCalledWith(userPeerId);
        });
    });

    it('gives sender avatars button semantics and routes Enter and Space through click', () => {
        const host = document.createElement('div');
        const avatar = configureConversationSenderAvatar(document.createElement('div'), 'Open profile');
        const onClick = vi.fn();
        avatar.addEventListener('click', onClick);
        host.addEventListener('keydown', activateConversationSenderAvatarFromKeyboard);
        host.append(avatar);

        expect(avatar.getAttribute('role')).toBe('button');
        expect(avatar.tabIndex).toBe(0);
        expect(avatar.getAttribute('aria-label')).toBe('Open profile');

        for(const key of ['Enter', ' ']) {
            const event = new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true});
            avatar.dispatchEvent(event);
            expect(event.defaultPrevented).toBe(true);
        }
        expect(onClick).toHaveBeenCalledTimes(2);
    });

    it('keeps profile routing out of sidebar dialog rows', () => {
        const source = readFileSync(resolve(process.cwd(), 'src/lib/appDialogsManager.js'), 'utf8');
        expect(source).not.toContain('userProfileRouting');
        expect(source).not.toContain('userProfilePopup');
    });
});
