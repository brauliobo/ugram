import '@helpers/peerIdPolyfill';
import {AppMessagesManager} from '@appManagers/appMessagesManager';
import {ChatType} from '@components/chat/chatType';
import {shouldRenderForwardButton} from '@components/chat/forwardButton';
import type {Message} from '@layer';

const createMessage = (overrides: object = {}) => ({
  _: 'message',
  id: 1,
  mid: 1,
  peerId: (100 as UserId).toPeerId(),
  date: 1,
  message: 'hello',
  pFlags: {},
  ...overrides
}) as unknown as Message.message;

const createManager = (noForwards = false) => ({
  isEphemeralMessage: () => false,
  appPeersManager: {
    noForwards: () => noForwards
  }
}) as unknown as AppMessagesManager;

const canForward = (message: Message.message | Message.messageService, noForwards = false) => {
  return AppMessagesManager.prototype.canForward.call(createManager(noForwards), message);
};

describe('message forward affordance', () => {
  test('renders for ordinary messages', () => {
    const message = createMessage();

    expect(shouldRenderForwardButton(message, ChatType.Chat, canForward(message))).toBe(true);
  });

  test('renders for messages in bot chats', () => {
    const message = createMessage({
      peerId: (200 as UserId).toPeerId(),
      fromId: (200 as UserId).toPeerId()
    });

    expect(shouldRenderForwardButton(message, ChatType.Chat, canForward(message))).toBe(true);
  });

  test('hides for protected content and chat-level no-forward settings', () => {
    const protectedMessage = createMessage({pFlags: {noforwards: true}});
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
      peerId: (100 as UserId).toPeerId(),
      date: 1,
      pFlags: {},
      action: {_: 'messageActionEmpty'}
    } as unknown as Message.messageService;
    const message = createMessage();
    const savedMessage = createMessage({fwd_from: {saved_from_msg_id: 10}});

    expect(canForward(serviceMessage)).toBe(false);
    expect(shouldRenderForwardButton(serviceMessage, ChatType.Chat, true)).toBe(false);
    expect(shouldRenderForwardButton(message, ChatType.Pinned, true)).toBe(false);
    expect(shouldRenderForwardButton(message, ChatType.Scheduled, true)).toBe(false);
    expect(shouldRenderForwardButton(savedMessage, ChatType.Chat, true)).toBe(false);
  });
});
