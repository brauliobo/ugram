import {describe, expect, it} from 'vitest';
import {TypingActionKind} from '@backend/model/kinds.js';
import model from './index.js';

describe('telegram backend model (W6 additions)', () => {
  it('maps sendMessageGamePlayAction to TypingActionKind.GAME_PLAY', () => {
    expect(model.message.typingActionKind({_: 'sendMessageGamePlayAction'})).toBe(TypingActionKind.GAME_PLAY);
  });

  it('reads peer channel delete, disabled username, and attach menu peer types', () => {
    expect(model.peer.canDeleteChannel({pFlags: {can_delete_channel: true}})).toBe(true);
    expect(model.peer.canDeleteChannel({pFlags: {}})).toBe(false);
    expect(model.peer.isUsernameDisabled({pFlags: {disabled: true}})).toBe(true);
    expect(model.peer.isUsernameDisabled({pFlags: {}})).toBe(false);

    const bot = {
      peer_types: [
        {_: 'attachMenuPeerTypeBotPM'},
        {_: 'attachMenuPeerTypeChat'}
      ]
    };
    expect(model.peer.supportsAttachMenuPeerType(bot, 'bots')).toBe(true);
    expect(model.peer.supportsAttachMenuPeerType(bot, 'groups')).toBe(true);
    expect(model.peer.supportsAttachMenuPeerType(bot, 'channels')).toBe(false);
    expect(model.peer.supportsAttachMenuPeerType(bot, 'unknown')).toBe(false);
  });

  it('reads message list result variants and builds messageRange', () => {
    expect(model.message.isMessagesNotModified({_: 'messages.messagesNotModified'})).toBe(true);
    expect(model.message.isMessagesNotModified({_: 'messages.messages'})).toBe(false);
    expect(model.message.isMessagesComplete({_: 'messages.messages'})).toBe(true);
    expect(model.message.isMessagesComplete({_: 'messages.messagesSlice'})).toBe(false);
    expect(model.message.createRange(1, 100)).toEqual({_: 'messageRange', min_id: 1, max_id: 100});
  });

  it('checks location file_reference and builds chatlistInviteAlready', () => {
    expect(model.media.hasFileReference({file_reference: new Uint8Array([1])})).toBe(true);
    expect(model.media.hasFileReference({})).toBe(false);
    expect(model.dialog.createChatlistInviteAlready({missing_peers: [1]}, 5)).toEqual({
      _: 'chatlists.chatlistInviteAlready',
      missing_peers: [1],
      already_peers: [],
      filter_id: 5
    });
  });
});
