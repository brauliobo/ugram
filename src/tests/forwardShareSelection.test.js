import { createForwardShareSelectionController, getForwardFooterMode, getForwardForumParentPeerIds, getForwardSelectionPeerIds, getForwardUseTopics, shouldOpenForumTopicSelector, updateForwardSelection } from '@components/popups/forwardShareSelection';
describe('forward share selection', () => {
    it.each([
        [undefined, true],
        [false, true],
        [true, false]
    ])('maps noTopics=%s to useTopics=%s', (noTopics, expected) => {
        expect(getForwardUseTopics(noTopics)).toBe(expected);
    });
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
    it('drills into forums and sends an explicit multi-recipient topic payload', async () => {
        const sent = [];
        let closed = 0;
        const controller = createForwardShareSelectionController({
            recipients: [
                {peerId: 42, isForum: true},
                {peerId: 84}
            ],
            topicsByPeerId: {
                42: [{threadId: 7}, {threadId: 8}]
            },
            onSend: async (payload) => sent.push(payload),
            onClose: () => closed++
        });
        controller.activateRecipient(42);
        expect(controller.getSnapshot().view).toBe('topics');
        controller.activateTopic(7);
        controller.back();
        controller.activateRecipient(84);
        expect(sent).toEqual([]);
        expect(closed).toBe(0);
        await controller.send();
        expect(sent).toEqual([[
            {key: '42_7', peerId: 42, threadId: 7},
            {key: '84', peerId: 84}
        ]]);
        expect(closed).toBe(1);
    });
    it('selects a forum parent directly when topics are disabled', () => {
        const controller = createForwardShareSelectionController({
            useTopics: false,
            recipients: [{peerId: 42, isForum: true}],
            topicsByPeerId: {42: [{threadId: 7}]},
            onSend: async () => undefined,
            onClose: () => undefined
        });
        controller.activateRecipient(42);
        expect(controller.getSnapshot()).toMatchObject({
            view: 'recipients',
            selected: [{key: '42', peerId: 42}]
        });
    });
});
