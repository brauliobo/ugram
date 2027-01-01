import {describe, expect, it} from 'vitest';
import {ChatRight, EntityKind} from '@backend/model';
import telegramModel from './index.js';

describe('telegram model W5b additions', () => {
  it('checks strict broadcast flag separately from isBroadcastChannel', () => {
    const channelNoFlags = {_: 'channel', pFlags: {}};
    const channelBroadcast = {_: 'channel', pFlags: {broadcast: true}};
    const channelForbiddenBroadcast = {_: 'channelForbidden', pFlags: {broadcast: true}};
    const channelForbiddenNoFlags = {_: 'channelForbidden', pFlags: {}};

    expect(telegramModel.peer.isBroadcast(channelNoFlags)).toBe(false);
    expect(telegramModel.peer.isBroadcastChannel(channelNoFlags)).toBe(true);
    expect(telegramModel.peer.isBroadcast(channelBroadcast)).toBe(true);
    expect(telegramModel.peer.isBroadcast(channelForbiddenBroadcast)).toBe(true);
    expect(telegramModel.peer.isBroadcast(channelForbiddenNoFlags)).toBe(false);
    expect(telegramModel.peer.isBroadcast(null)).toBe(false);
  });

  it('reads community link metadata and request visibility', () => {
    expect(telegramModel.peer.linkedCommunityId({_: 'channel', linked_community_id: 42})).toBe(42);
    expect(telegramModel.peer.linkedCommunityId({_: 'chat', linked_community_id: 42})).toBeUndefined();
    expect(telegramModel.peer.communityLinkedPeerKind(
      {_: 'channel', pFlags: {left: true}},
      {pFlags: {can_view_history: true}},
      undefined
    )).toBe('viewable');
    expect(telegramModel.peer.isCommunityRequestVisible({pFlags: {visible: true}})).toBe(true);
    expect(telegramModel.peer.isCommunityRequestVisible({pFlags: {}})).toBe(false);
    expect(telegramModel.peer.isCommunityRequestVisible(null)).toBe(false);
  });

  it('builds emojiStatusEmpty and updates saved gift pinned flag without mutating original', () => {
    expect(telegramModel.input.emojiStatus({empty: true})).toEqual({_: 'emojiStatusEmpty'});
    expect(telegramModel.input.emojiStatus({documentId: '123', until: 999})).toEqual({
      _: 'emojiStatus',
      document_id: '123',
      until: 999
    });

    const original = {saved: {pFlags: {}}};
    const pinned = telegramModel.gift.withSavedPinned(original, true);
    expect(telegramModel.gift.isSavedPinnedToTop(pinned.saved)).toBe(true);
    expect(telegramModel.gift.isSavedPinnedToTop(original.saved)).toBe(false);
    const unpinned = telegramModel.gift.withSavedPinned(pinned, false);
    expect(telegramModel.gift.isSavedPinnedToTop(unpinned.saved)).toBe(false);
  });

  it('reads folderFlags and builds dialogFilter and businessBotRecipients inputs', () => {
    expect(telegramModel.dialog.folderFlags({pFlags: {contacts: true, bots: true}})).toEqual({
      excludeRead: false,
      excludeMuted: false,
      contacts: true,
      bots: true,
      broadcasts: false,
      groups: false,
      nonContacts: false
    });
    expect(telegramModel.input.dialogFilter({id: 5})).toEqual({_: 'dialogFilter', id: 5});
    expect(telegramModel.input.businessBotRecipients({
      existingChats: true,
      newChats: false,
      contacts: true,
      nonContacts: false,
      excludeSelected: true,
      users: [1, 2],
      excludeUsers: []
    })).toEqual({
      _: 'businessBotRecipients',
      pFlags: {
        existing_chats: true,
        new_chats: undefined,
        contacts: true,
        non_contacts: undefined,
        exclude_selected: true
      },
      users: [1, 2],
      exclude_users: undefined
    });
  });

  it('supports participant rights round-trip and sidebarRight model helpers', () => {
    const bannedRights = telegramModel.input.chatBannedRights({
      untilDate: 0,
      flags: {[ChatRight.SEND_TEXT]: true, [ChatRight.MANAGE_LINKED_PEERS]: true}
    });
    expect(bannedRights).toEqual({
      _: 'chatBannedRights',
      until_date: 0,
      pFlags: {send_plain: true, manage_linked_peers: true}
    });
    expect(telegramModel.participant.hasRightFlag(bannedRights, ChatRight.SEND_TEXT)).toBe(true);
    expect(telegramModel.participant.hasRightFlag(bannedRights, ChatRight.PIN_MESSAGES)).toBe(false);

    const adminRights = telegramModel.input.chatAdminRights({
      [ChatRight.CHANGE_INFO]: true,
      [ChatRight.OTHER]: true
    });
    expect(adminRights).toEqual({
      _: 'chatAdminRights',
      pFlags: {change_info: true, other: true}
    });
    expect(telegramModel.participant.rightsFlags(adminRights)).toEqual({
      [ChatRight.CHANGE_INFO]: true,
      [ChatRight.OTHER]: true
    });

    const banned = telegramModel.participant.createBanned({userId: 5, kickedBy: 1, date: 100});
    expect(telegramModel.participant.isBanned(banned)).toBe(true);
    expect(telegramModel.participant.isBannedRecord(banned)).toBe(true);

    const originalMsg = {_: 'message', media: {_: 'messageMediaPoll', poll: {pFlags: {}}}};
    const closedMsg = telegramModel.message.cloneWithClosedPoll(originalMsg);
    expect(telegramModel.poll.isClosed(closedMsg.media.poll)).toBe(true);
    expect(telegramModel.poll.isClosed(originalMsg.media.poll)).toBe(false);

    expect(telegramModel.peer.createAbsStats(10, true)).toEqual({
      _: 'statsAbsValueAndPrev',
      current: 10,
      previous: 0,
      approximate: true
    });
    expect(telegramModel.peer.isHidden({pFlags: {hidden: true}})).toBe(true);
    expect(telegramModel.peer.isHidden({pFlags: {}})).toBe(false);
    expect(telegramModel.peer.photo({_: 'user', photo: {_: 'userProfilePhoto', dc_id: 2}})).toEqual({
      _: 'userProfilePhoto',
      dc_id: 2
    });
    expect(telegramModel.participant.adminLogActionType({action: {_: 'channelAdminLogEventActionChangeTitle'}})).toBe('channelAdminLogEventActionChangeTitle');
    expect(telegramModel.participant.adminLogActionType(null)).toBeUndefined();
    expect(telegramModel.entity.create(EntityKind.BLOCKQUOTE, {collapsed: true, offset: 0, length: 5})).toEqual({
      _: 'messageEntityBlockquote',
      pFlags: {collapsed: true},
      offset: 0,
      length: 5
    });
    expect(telegramModel.entity.create(EntityKind.BLOCKQUOTE, {collapsed: undefined, offset: 1, length: 3})).toEqual({
      _: 'messageEntityBlockquote',
      offset: 1,
      length: 3
    });
  });
});
