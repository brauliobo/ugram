import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {Chat, CommunityPeerRequest, User} from '@layer';
import '@helpers/peerIdPolyfill';
import {
  createCommunityCreateController,
  createCommunityPendingRequestsController,
  filterCommunityCandidates,
  getCommunityEditChanges,
  getCommunityPeerPresentation,
  validateCommunityTitle
} from '@components/vueTabs/communityManagementModel';

function channel(id: number, title: string, broadcast = false) {
  return {
    _: 'channel',
    id: id as ChatId,
    access_hash: id,
    title,
    photo: {_:'chatPhotoEmpty'},
    date: 1,
    pFlags: {megagroup: !broadcast, broadcast}
  } as unknown as Chat.channel;
}

function bot(id: number, username: string) {
  return {
    _: 'user',
    id: id as UserId,
    first_name: 'Community',
    last_name: 'Bot',
    username,
    pFlags: {bot: true}
  } as unknown as User.user;
}

function request(channelId: number): CommunityPeerRequest {
  return {
    _: 'communityPeerRequest',
    pFlags: {visible: true},
    peer: {_: 'peerChannel', channel_id: channelId},
    requested_by: 7,
    date: 1
  };
}

describe('community management model', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps peer-specific copy aligned with the linked peer kind', () => {
    expect(getCommunityPeerPresentation(bot(1, 'helper')).titleKey)
    .toBe('Community.AddBot');
    expect(getCommunityPeerPresentation(channel(2, 'News', true)).descriptionKey)
    .toBe('Community.ChannelDescription');
    expect(getCommunityPeerPresentation(channel(3, 'Group')).addedKey)
    .toBe('Community.GroupAdded');
  });

  it('filters candidate chats and bots using the same normalized query', () => {
    const result = filterCommunityCandidates(
      [channel(10, 'Design Team'), channel(11, 'Announcements', true)],
      [bot(12, 'design_helper'), bot(13, 'billing')],
      ' DESIGN '
    );
    expect(result).toEqual([
      (10 as ChatId).toPeerId(true),
      (12 as UserId).toPeerId(false)
    ]);
  });

  it('validates community names and reports edit dirty state by permission', () => {
    expect(validateCommunityTitle('  Community  ')).toBe(true);
    expect(validateCommunityTitle('')).toBe(false);
    expect(getCommunityEditChanges({
      title: 'Changed',
      savedTitle: 'Original',
      mode: 'all',
      savedMode: 'all',
      hasAvatarPreview: false,
      permissions: {canEditInfo: false, canManageChats: true, canDeleteCommunity: false}
    })).toEqual({dirty: false, canSave: false});
  });

  it('creates a community, persists initial fields, then opens edit', async() => {
    const createCommunity = vi.fn().mockResolvedValue(50 as ChatId);
    const editTitle = vi.fn().mockResolvedValue(undefined);
    const editDefaultBannedRightsMode = vi.fn().mockResolvedValue(undefined);
    const openEditCommunity = vi.fn().mockResolvedValue(undefined);
    const notify = vi.fn();
    const controller = createCommunityCreateController({
      peerId: (20 as ChatId).toPeerId(true),
      managers: {
        createCommunity,
        togglePeerLink: vi.fn().mockResolvedValue({status: 'linked'}),
        editDefaultBannedRightsMode,
        appChatsManager: {
          editTitle,
          editPhoto: vi.fn()
        }
      },
      isAlive: () => true,
      openEditCommunity,
      notify
    });

    await expect(controller.submit({
      title: '  New community  ',
      visibility: 'visible',
      mode: 'admins',
      hasAvatarPreview: false
    })).resolves.toBe(true);

    expect(createCommunity).toHaveBeenCalledWith({
      title: 'New community',
      peerId: (20 as ChatId).toPeerId(true),
      hidden: false
    });
    expect(editTitle).not.toHaveBeenCalled();
    expect(editDefaultBannedRightsMode).toHaveBeenCalledWith(50 as ChatId, 'admins');
    expect(openEditCommunity).toHaveBeenCalledWith(50 as ChatId);
    expect(notify).toHaveBeenCalledWith('Community.Created');
  });

  it('flushes a staged pending request before bulk approval', async() => {
    const pending = request(30);
    const order: string[] = [];
    const controller = createCommunityPendingRequestsController({
      communityId: 40 as ChatId,
      managers: {
        getPeerLinkRequests: vi.fn().mockResolvedValue({
          requests: [pending],
          total_count: 1,
          next_offset: ''
        }),
        togglePeerLinkRequestApproval: vi.fn().mockImplementation(async() => {
          order.push('single');
        }),
        toggleAllPeerLinkRequestApproval: vi.fn().mockImplementation(async() => {
          order.push('all');
        }),
        appChatsManager: {
          getChat: vi.fn().mockResolvedValue({
            _: 'community',
            id: 40 as ChatId,
            title: 'Community',
            pFlags: {},
            default_banned_rights: {_: 'chatBannedRights', pFlags: {}}
          })
        }
      },
      confirmAll: async() => true,
      showUndo: () => {},
      showError: async() => {},
      notify: vi.fn(),
      close: vi.fn()
    });
    await controller.start();
    controller.stage(pending, false);
    await controller.applyAll(false);
    expect(order).toEqual(['single', 'all']);
  });
});
