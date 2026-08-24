import '@helpers/peerIdPolyfill';
import type {ChatInviteImporter, MessagesChatInviteImporters, User} from '@layer';
import {createChatRequestsController} from '@components/vueTabs/chatRequestsModel';

function importer(userId: number, date: number): ChatInviteImporter {
  return {
    _: 'chatInviteImporter',
    user_id: userId,
    date,
    pFlags: {requested: true}
  };
}

function user(id: number, firstName: string, username: string): User {
  return {
    _: 'user',
    id,
    access_hash: 1,
    first_name: firstName,
    username,
    pFlags: {}
  } as User;
}

function importersResult(importers: ChatInviteImporter[], users: User[]): MessagesChatInviteImporters {
  return {
    _: 'messages.chatInviteImporters',
    count: importers.length,
    importers,
    users
  };
}

describe('chatRequestsModel', () => {
  it('loads requested members through the manager and paginates from the last importer', async() => {
    const calls: Array<Record<string, unknown>> = [];
    const pages = [
      importersResult(
        Array.from({length: 50}, (_, index) => importer(index + 101, 20 - index)),
        [user(101, 'Ada', 'ada')]
      ),
      importersResult([importer(102, 10)], [user(102, 'Grace', 'grace')])
    ];
    const getChatInviteImporters = vi.fn(async(options: Record<string, unknown>) => {
      calls.push(options);
      return pages[calls.length - 1];
    });
    const controller = createChatRequestsController({
      chatId: 77 as ChatId,
      managers: {
        appChatInvitesManager: {getChatInviteImporters},
        appChatsManager: {
          isBroadcast: async() => false,
          hideChatJoinRequest: async() => {}
        }
      }
    });

    await controller.load();
    await controller.loadMore();

    expect(calls).toEqual([
      {
        chatId: 77,
        limit: 50,
        offsetDate: undefined,
        offsetUserId: undefined,
        q: '',
        requested: true
      },
      {
        chatId: 77,
        limit: 50,
        offsetDate: -29,
        offsetUserId: 150,
        q: '',
        requested: true
      }
    ]);
    expect(controller.getSnapshot().rows[0].title).toBe('Ada');
    expect(controller.getSnapshot().rows[50].title).toBe('Grace');
  });

  it('filters by query, approves and dismisses requests, and counts changes', async() => {
    const actions: Array<[UserId, boolean]> = [];
    const getChatInviteImporters = vi.fn(async({q}: {q?: string}) => importersResult(
      [importer(q ? 102 : 101, 20)],
      [user(q ? 102 : 101, q ? 'Grace' : 'Ada', q ? 'grace' : 'ada')]
    ));
    const navigate = vi.fn();
    const controller = createChatRequestsController({
      chatId: 77 as ChatId,
      managers: {
        appChatInvitesManager: {getChatInviteImporters},
        appChatsManager: {
          isBroadcast: async() => true,
          hideChatJoinRequest: async(_chatId, userId, approved) => {
            actions.push([userId, approved]);
          }
        }
      }
    });

    await controller.load('Grace');
    expect(controller.getSnapshot().rows[0]).toMatchObject({title: 'Grace', username: 'grace'});
    expect(await controller.toggleRequest(102, true)).toBe(true);
    expect(controller.getChangedLength()).toBe(1);
    expect(actions).toEqual([[102, true]]);
    expect(await controller.toggleRequest(102, false)).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not call managers after disposal', async() => {
    const getChatInviteImporters = vi.fn();
    const controller = createChatRequestsController({
      chatId: 77 as ChatId,
      managers: {
        appChatInvitesManager: {getChatInviteImporters},
        appChatsManager: {
          isBroadcast: async() => false,
          hideChatJoinRequest: async() => {}
        }
      }
    });

    controller.dispose();

    expect(await controller.load()).toBe(false);
    expect(getChatInviteImporters).not.toHaveBeenCalled();
  });
});
