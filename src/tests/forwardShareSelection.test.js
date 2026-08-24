import { getForwardFooterMode, getForwardForumParentPeerIds, getForwardSelectionPeerIds, shouldOpenForumTopicSelector, updateForwardSelection } from '@components/popups/forwardShareSelection';
describe('forward share selection', () => {
    it('keeps forum recipients in the parent grid when topic selection is disabled', () => {
        expect(shouldOpenForumTopicSelector({
            useTopics: false,
            isForum: true,
            isBotforum: false,
            isMonoforum: false
        })).toBe(false);
        expect(shouldOpenForumTopicSelector({
            useTopics: false,
            isForum: false,
            isBotforum: true,
            isMonoforum: false
        })).toBe(false);
    });
    it('preserves topic navigation for pickers that explicitly enable it', () => {
        expect(shouldOpenForumTopicSelector({
            useTopics: true,
            isForum: true,
            isBotforum: false,
            isMonoforum: false
        })).toBe(true);
        expect(shouldOpenForumTopicSelector({
            useTopics: true,
            isForum: false,
            isBotforum: false,
            isMonoforum: true
        })).toBe(true);
    });
    it('switches the footer from copy-link to send after selection', () => {
        expect(getForwardFooterMode({
            canCopyLink: true,
            hasSelection: false,
            hasMessage: false
        })).toBe('copy-link');
        expect(getForwardFooterMode({
            canCopyLink: true,
            hasSelection: true,
            hasMessage: false
        })).toBe('send');
        expect(getForwardFooterMode({
            canCopyLink: false,
            hasSelection: false,
            hasMessage: false
        })).toBe('hidden');
    });
    it('keeps a selected forum topic tied to its parent recipient', () => {
        const topic = {
            peerId: 42,
            threadId: 7,
            key: '42_7'
        };
        expect(getForwardForumParentPeerIds([topic.key])).toEqual([42]);
        expect(getForwardSelectionPeerIds([topic])).toEqual([42]);
        expect(updateForwardSelection([], topic, true)).toEqual([topic]);
    });
    it('replaces the forum parent with its topic before forwarding', () => {
        const parent = {
            peerId: 42,
            key: '42'
        };
        const topic = {
            peerId: 42,
            threadId: 7,
            key: '42_7'
        };
        expect(updateForwardSelection([parent], topic, true)).toEqual([topic]);
    });
});
