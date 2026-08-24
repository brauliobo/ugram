import '@helpers/peerIdPolyfill';
import type {Chat, ChatFull, ChatInviteImporter, ExportedChatInvite, User} from '@layer';
import {createChatInviteLinkController, createChatInviteLinksController, type ChatInvite} from '@components/vueTabs/inviteLinksModel';

function invite(link: string, title: string, extra: Partial<ExportedChatInvite> = {}) {
  return {
    _: 'chatInviteExported',
    link,
    title,
    admin_id: 10,
    date: 100,
    start_date: 100,
    expire_date: 0,
    usage_limit: 0,
    usage: 0,
    requested: 0,
    pFlags: {},
    ...extra
  } as ExportedChatInvite.chatInviteExported;
}

function chat() {
  return {
    _: 'channel',
    id: 77,
    title: 'Preview channel',
    usernames: [{username: 'preview', pFlags: {active: true}}],
    pFlags: {broadcast: true, creator: true}
  } as unknown as Chat.channel;
}

function full() {
  return {
    _: 'channelFull',
    id: 77,
    about: '',
    pFlags: {},
    exported_invite: invite('https://t.me/+primary', 'Primary')
  } as unknown as ChatFull.channelFull;
}

describe('inviteLinksModel', () => {
  it('filters and preserves create, edit, revoke, and delete actions through managers', async() => {
    const first = invite('https://t.me/+first', 'First link');
    const second = invite('https://t.me/+second', 'Second link');
    const revoked = invite('https://t.me/+revoked', 'Revoked link', {pFlags: {revoked: true}});
    const calls: string[] = [];
    const managers = {
      appChatsManager: {getChat: async() => chat()},
      appProfileManager: {getChatFull: async() => full()},
      appChatInvitesManager: {
        getExportedChatInvites: async({revoked: isRevoked}: {revoked?: boolean}) => ({
          _: 'messages.exportedChatInvites' as const,
          count: isRevoked ? 1 : 2,
          invites: isRevoked ? [revoked] : [first, second],
          users: [] as User[]
        }),
        getAdminsWithInvites: async() => ({_: 'messages.chatAdminsWithInvites' as const, admins: [] as any[], users: [] as User[]}),
        exportChatInvite: async() => {
          calls.push('create');
          return invite('https://t.me/+created', 'Created');
        },
        editExportedChatInvite: async({revoked: isRevoked}: {revoked?: boolean}) => {
          calls.push(isRevoked ? 'revoke' : 'edit');
          return {
            _: 'messages.exportedChatInvite' as const,
            invite: isRevoked ? {...first, pFlags: {revoked: true}} : {...first, title: 'Edited'},
            users: [] as User[]
          };
        },
        deleteExportedChatInvite: async() => {
          calls.push('delete');
        },
        deleteRevokedExportedChatInvites: async() => {
          calls.push('delete-all');
        }
      }
    } as any;
    const controller = createChatInviteLinksController({
      payload: {chatId: 77 as ChatId},
      managers
    });

    await controller.load();
    expect(controller.getSnapshot().active.map((row) => row.title)).toEqual(['First link', 'Second link']);
    controller.setFilter('second');
    expect(controller.getVisibleRows(controller.getSnapshot().active).map((row) => row.title)).toEqual(['Second link']);
    await controller.createInvite({title: 'Created'});
    await controller.editInvite(first, {title: 'Edited'});
    await controller.revokeInvite(first);
    await controller.deleteInvite(revoked as ChatInvite);
    await controller.deleteAllRevoked();
    expect(calls).toEqual(['create', 'edit', 'revoke', 'delete', 'delete-all']);
    expect(controller.getSnapshot().revoked).toEqual([]);
    controller.dispose();
  });

  it('loads importer pages, filters them, and routes approval through the chat manager', async() => {
    const importer: ChatInviteImporter = {
      _: 'chatInviteImporter',
      user_id: 42,
      date: 120,
      pFlags: {requested: true}
    };
    const user = {
      _: 'user',
      id: 42,
      first_name: 'Ada',
      username: 'ada',
      pFlags: {}
    } as unknown as User;
    const actions: Array<[PeerId, boolean]> = [];
    const controller = createChatInviteLinkController({
      payload: {
        chatId: 77 as ChatId,
        chatInvite: invite('https://t.me/+requests', 'Requests', {requested: 1})
      },
      managers: {
        appChatInvitesManager: {
          getChatInviteImporters: async() => ({
            _: 'messages.chatInviteImporters' as const,
            count: 1,
            importers: [importer],
            users: [user]
          })
        },
        appChatsManager: {
          hideChatJoinRequest: async(_chatId: ChatId, peerId: UserId, approved: boolean) => {
            actions.push([peerId as PeerId, approved]);
          }
        }
      }
    });

    await controller.load('ada');
    expect(controller.getSnapshot().rows[0]).toMatchObject({title: 'Ada', username: 'ada', requested: true});
    expect(await controller.toggleRequest(42, true)).toBe(true);
    expect(actions).toEqual([[42, true]]);
    expect(controller.getSnapshot().rows).toEqual([]);
    controller.dispose();
  });
});
