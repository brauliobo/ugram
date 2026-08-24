import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { tryOpenInConversationUserProfile } from '@components/chat/userProfileRouting';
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
        ['mobile', { isMobile: true }],
        ['group or channel', { peerId: nonUserPeerId }],
        ['message action link', { isPeerIdentity: false }]
    ])('keeps the existing conversation path for %s', (_name, overrides) => {
        const openProfile = vi.fn();
        expect(tryOpenInConversationUserProfile(Object.assign({ peerId: userPeerId, isMobile: false, isPeerIdentity: true, openProfile }, overrides))).toBe(false);
        expect(openProfile).not.toHaveBeenCalled();
    });
    it('keeps profile routing out of sidebar dialog rows', () => {
        const source = readFileSync(resolve(process.cwd(), 'src/lib/appDialogsManager.js'), 'utf8');
        expect(source).not.toContain('tryOpenDialogUserProfile');
        expect(source).not.toContain('userProfilePopup');
    });
});
