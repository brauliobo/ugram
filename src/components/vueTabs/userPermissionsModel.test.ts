import '@helpers/peerIdPolyfill';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {ChannelParticipant, Chat, ChatAdminRights, User} from '@layer';
import type {Middleware} from '@helpers/middleware';
import {
  createUserPermissionsController,
  type UserPermissionsManagers,
  type UserPermissionsTabBridge
} from '@components/vueTabs/userPermissionsModel';

const myId = (1 as UserId).toPeerId(false);
const participantId = (20 as UserId).toPeerId(false);

function makeTab() {
  return {
    header: document.createElement('div'),
    title: document.createElement('div'),
    container: document.createElement('div'),
    content: document.createElement('div'),
    middleware: (() => true) as unknown as Middleware,
    slider: {},
    close: vi.fn(() => true),
    setConfirmationGuard: vi.fn()
  } as unknown as UserPermissionsTabBridge;
}

function makeUser(): User.user {
  return {
    _: 'user',
    id: participantId.toUserId(),
    pFlags: {},
    first_name: 'Admin',
    username: 'admin'
  } as User.user;
}

function makeChannel(): Chat.channel {
  return {
    _: 'channel',
    id: 10,
    access_hash: 1,
    title: 'Group',
    date: 1,
    pFlags: {megagroup: true},
    default_banned_rights: {
      _: 'chatBannedRights',
      until_date: 0,
      pFlags: {}
    }
  } as Chat.channel;
}

function makeCommunity(): Chat.community {
  return {
    _: 'community',
    id: 10,
    access_hash: 1,
    title: 'Community',
    date: 1,
    pFlags: {creator: true},
    admin_rights: {
      _: 'chatAdminRights',
      pFlags: {
        change_info: true,
        manage_linked_peers: true,
        ban_users: true,
        add_admins: true
      }
    }
  } as Chat.community;
}

function makeManagers(options: {
  chat: Chat,
  isChannel?: boolean,
  isGroup?: boolean,
  editAdmin?: ReturnType<typeof vi.fn>,
  editBanned?: ReturnType<typeof vi.fn>
}): UserPermissionsManagers {
  return {
    appChatsManager: {
      getChat: vi.fn(async() => options.chat),
      isChannel: vi.fn(async() => !!options.isChannel),
      editAdmin: (options.editAdmin || vi.fn(async() => options.chat.id as ChatId)) as UserPermissionsManagers['appChatsManager']['editAdmin'],
      editBanned: (options.editBanned || vi.fn(async() => undefined)) as UserPermissionsManagers['appChatsManager']['editBanned'],
      clearChannelParticipantBannedRights: vi.fn(async() => undefined),
      kickFromChat: vi.fn(async() => undefined),
      toggleJoinRequest: vi.fn(async() => undefined)
    },
    appCommunitiesManager: {
      reloadCommunity: vi.fn(async() => undefined)
    },
    appUsersManager: {
      getUser: vi.fn(async() => makeUser())
    },
    appPeersManager: {
      isAnyGroup: vi.fn(async() => !!options.isGroup)
    },
    appProfileManager: {
      getChannelFull: vi.fn(async() => ({guard_bot_id: undefined} as any))
    },
    appMessagesManager: {
      addBotToChat: vi.fn(async() => undefined),
      startBot: vi.fn(async() => undefined)
    }
  };
}

describe('user permissions controller', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads chat restrictions, derives banned rights, and saves through appChatsManager', async() => {
    const tab = makeTab();
    const participant: ChannelParticipant.channelParticipantBanned = {
      _: 'channelParticipantBanned',
      pFlags: {},
      peer: {
        _: 'peerUser',
        user_id: participantId.toUserId()
      },
      date: 1,
      banned_rights: {
        _: 'chatBannedRights',
        until_date: 0,
        pFlags: {}
      },
      kicked_by: myId
    };
    const editBanned = vi.fn(async() => undefined);
    const managers = makeManagers({
      chat: makeChannel(),
      isChannel: true,
      editBanned
    });
    const controller = createUserPermissionsController({
      tab,
      payload: {
        participant,
        chatId: 10 as ChatId,
        userId: participantId.toUserId()
      },
      managers,
      myId
    });

    await controller.start();
    expect(controller.getSnapshot()).toMatchObject({
      isReady: true,
      isAdminMode: false,
      canClearException: true,
      duration: expect.any(Number)
    });

    controller.setField('send_photos', false);
    controller.setDuration(86400);
    expect(controller.getSnapshot().hasChanges).toBe(true);
    await expect(controller.save()).resolves.toBe(true);

    expect(editBanned).toHaveBeenCalledWith(
      10,
      participant,
      expect.objectContaining({
        _: 'chatBannedRights',
        until_date: 86400,
        pFlags: expect.objectContaining({send_photos: true})
      })
    );
    expect(tab.close).toHaveBeenCalledOnce();
  });

  it('preserves community admin rights and routes updates through editAdmin', async() => {
    const tab = makeTab();
    const originalRights: ChatAdminRights = {
      _: 'chatAdminRights',
      pFlags: {
        change_info: true,
        manage_linked_peers: true,
        ban_users: true,
        add_admins: true,
        other: true
      }
    };
    const participant: ChannelParticipant.channelParticipantAdmin = {
      _: 'channelParticipantAdmin',
      pFlags: {can_edit: true},
      user_id: participantId.toUserId(),
      promoted_by: myId.toUserId(),
      date: 1,
      admin_rights: originalRights,
      rank: 'Custom rank'
    };
    const editAdmin = vi.fn(async() => participant);
    const onUpdated = vi.fn(async() => undefined);
    const managers = makeManagers({
      chat: makeCommunity(),
      editAdmin
    });
    const controller = createUserPermissionsController({
      tab,
      payload: {
        communityId: 10 as ChatId,
        participantId,
        participant,
        editingAdmin: true,
        onUpdated
      },
      managers,
      myId
    });

    await controller.start();
    expect(controller.getSnapshot()).toMatchObject({
      isReady: true,
      isAdminMode: true,
      canEdit: true,
      rank: 'Custom rank'
    });

    controller.setField('change_info', false);
    await expect(controller.save()).resolves.toBe(true);

    expect(editAdmin).toHaveBeenCalledWith(
      10,
      participant,
      expect.objectContaining({
        _: 'chatAdminRights',
        pFlags: expect.not.objectContaining({change_info: true})
      }),
      'Custom rank',
      true
    );
    expect(onUpdated).toHaveBeenCalledWith(participant);
    expect(tab.close).toHaveBeenCalledOnce();
  });

  it('does not mark a read-only community creator dirty on open', async() => {
    const tab = makeTab();
    const participant: ChannelParticipant.channelParticipantCreator = {
      _: 'channelParticipantCreator',
      pFlags: {},
      user_id: participantId.toUserId(),
      admin_rights: makeCommunity().admin_rights
    } as ChannelParticipant.channelParticipantCreator;
    const editAdmin = vi.fn(async() => participant);
    const managers = makeManagers({chat: makeCommunity(), editAdmin});
    const controller = createUserPermissionsController({
      tab,
      payload: {
        communityId: 10 as ChatId,
        participantId,
        participant,
        editingAdmin: true
      },
      managers,
      myId
    });

    await controller.start();
    expect(controller.getSnapshot().hasChanges).toBe(false);
    await expect(controller.save()).resolves.toBe(false);
    expect(editAdmin).not.toHaveBeenCalled();
  });
});
