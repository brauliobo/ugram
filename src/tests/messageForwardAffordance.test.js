import '@helpers/peerIdPolyfill';
import { AppMessagesManager } from '@appManagers/appMessagesManager';
import { ChatType } from '@components/chat/chatType';
import { shouldRenderForwardButton, shouldRenderGotoOriginalButton } from '@components/chat/forwardButton';
const createMessage = (overrides = {}) => (Object.assign({ _: 'message', id: 1, mid: 1, peerId: 100..toPeerId(), date: 1, message: 'hello', pFlags: {} }, overrides));
const createManager = (noForwards = false) => ({
    isEphemeralMessage: () => false,
    appPeersManager: {
        noForwards: () => noForwards
    }
});
const canForward = (message, noForwards = false) => {
    return AppMessagesManager.prototype.canForward.call(createManager(noForwards), message);
};
describe('message forward affordance', () => {
    test('renders for ordinary messages', () => {
        const message = createMessage();
        expect(shouldRenderForwardButton(message, ChatType.Chat, canForward(message))).toBe(true);
    });
    test('renders for messages in bot chats', () => {
        const message = createMessage({
            peerId: 200..toPeerId(),
            fromId: 200..toPeerId()
        });
        expect(shouldRenderForwardButton(message, ChatType.Chat, canForward(message))).toBe(true);
    });
    test('renders for bot media messages without optional flags', () => {
        const message = createMessage({
            pFlags: undefined,
            peerId: 200..toPeerId(),
            fromId: 200..toPeerId(),
            media: {_: 'messageMediaDocument', document: {mime_type: 'video/mp4'}}
        });
        expect(shouldRenderForwardButton(message, ChatType.Chat, true)).toBe(true);
    });
    test('hides for protected content and chat-level no-forward settings', () => {
        const protectedMessage = createMessage({ pFlags: { noforwards: true } });
        const unrestrictedMessage = createMessage();
        expect(shouldRenderForwardButton(protectedMessage, ChatType.Chat, canForward(protectedMessage))).toBe(false);
        expect(shouldRenderForwardButton(unrestrictedMessage, ChatType.Chat, canForward(unrestrictedMessage, true))).toBe(false);
    });
    test('hides for expiring media', () => {
        const message = createMessage({
            media: {
                _: 'messageMediaPhoto',
                ttl_seconds: 10
            }
        });
        expect(shouldRenderForwardButton(message, ChatType.Chat, canForward(message))).toBe(false);
    });
    test('hides for service messages and unsupported contexts', () => {
        const serviceMessage = {
            _: 'messageService',
            id: 1,
            mid: 1,
            peerId: 100..toPeerId(),
            date: 1,
            pFlags: {},
            action: { _: 'messageActionEmpty' }
        };
        const message = createMessage();
        const savedMessage = createMessage({ fwd_from: { saved_from_msg_id: 10 } });
        expect(canForward(serviceMessage)).toBe(false);
        expect(shouldRenderForwardButton(serviceMessage, ChatType.Chat, true)).toBe(false);
        expect(shouldRenderForwardButton(message, ChatType.Pinned, true)).toBe(false);
        expect(shouldRenderForwardButton(message, ChatType.Scheduled, true)).toBe(false);
        expect(shouldRenderForwardButton(savedMessage, ChatType.Chat, true)).toBe(false);
    });
    test('renders direct forward button instead of goto-original for channel posts in discussion groups', () => {
        const channelPostInGroup = createMessage({
            peerId: (-1456992865).toPeerId(true),
            fromId: (-1100000000).toPeerId(true),
            fwd_from: {_: 'messageFwdHeader', saved_from_msg_id: 42, channel_post: 42}
        });
        expect(shouldRenderForwardButton(channelPostInGroup, ChatType.Chat, true, {isGroup: true, isSavedMessages: false})).toBe(true);
        expect(shouldRenderGotoOriginalButton({
            savedFrom: '-1100000000_42',
            chatType: ChatType.Chat,
            peerId: (-1456992865).toPeerId(true),
            myId: (91118049).toPeerId(),
            fwdFrom: channelPostInGroup.fwd_from,
            isGroup: true
        })).toBe(false);
        expect(shouldRenderGotoOriginalButton({
            savedFrom: '-1100000000_42',
            chatType: ChatType.Chat,
            peerId: (91118049).toPeerId(),
            myId: (91118049).toPeerId(),
            fwdFrom: channelPostInGroup.fwd_from,
            isGroup: false
        })).toBe(true);
        expect(shouldRenderGotoOriginalButton({
            savedFrom: '-1456992865_42',
            chatType: ChatType.Pinned,
            peerId: (-1456992865).toPeerId(true),
            myId: (91118049).toPeerId(),
            fwdFrom: undefined,
            isGroup: true
        })).toBe(true);
    });
});
