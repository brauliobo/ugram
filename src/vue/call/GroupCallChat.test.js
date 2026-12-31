import {mountVueRegion} from '@/vue';
import GroupCallChat from '@/vue/call/GroupCallChat.vue';
import {mockBackend} from '@/tests/helpers/mockBackend';

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('GroupCallChat own-message deletion', () => {
  it('allows a non-admin member to delete their own message but not another member message', async() => {
    const deleteGroupCallMessages = vi.fn(async() => undefined);
    mockBackend({
      calls: {
        getCachedGroupCallMessages: vi.fn(async() => [
          {id: 11, from_id: {_: 'peerUser', user_id: 100}, message: 'Mine', date: 1},
          {id: 12, from_id: {_: 'peerUser', user_id: 200}, message: 'Theirs', date: 2}
        ]),
        getGroupCallStars: vi.fn(async() => ({total_stars: 0, top_donors: []})),
        deleteGroupCallMessages
      },
      chats: {
        hasRights: vi.fn(async() => false)
      },
      session: {
        getMyId: vi.fn(async() => 100)
      }
    });

    const host = document.createElement('div');
    document.body.append(host);
    const handle = mountVueRegion({
      component: GroupCallChat,
      props: {
        instance: {id: 42, chatId: 10, e2e: false}
      },
      target: host
    });

    try {
      await flush();
      const deleteButtons = host.querySelectorAll('.group-call-chat__delete');
      expect(deleteButtons).toHaveLength(2);

      deleteButtons[1].click();
      await flush();
      expect(deleteGroupCallMessages).not.toHaveBeenCalled();

      deleteButtons[0].click();
      await flush();
      expect(deleteGroupCallMessages).toHaveBeenCalledTimes(1);
      expect(deleteGroupCallMessages).toHaveBeenCalledWith(42, [11]);
    } finally {
      handle.unmount();
      host.remove();
    }
  });

  it('allows a call manager to delete another member message', async() => {
    const deleteGroupCallMessages = vi.fn(async() => undefined);
    mockBackend({
      calls: {
        getCachedGroupCallMessages: vi.fn(async() => [
          {id: 22, from_id: {_: 'peerUser', user_id: 200}, message: 'Other', date: 1}
        ]),
        getGroupCallStars: vi.fn(async() => ({total_stars: 0, top_donors: []})),
        deleteGroupCallMessages
      },
      chats: {
        hasRights: vi.fn(async() => true)
      },
      session: {
        getMyId: vi.fn(async() => 100)
      }
    });

    const host = document.createElement('div');
    document.body.append(host);
    const handle = mountVueRegion({
      component: GroupCallChat,
      props: {
        instance: {id: 42, chatId: 10, e2e: false}
      },
      target: host
    });

    try {
      await flush();
      const deleteButton = host.querySelector('.group-call-chat__delete');
      expect(deleteButton).toBeTruthy();

      deleteButton.click();
      await flush();
      expect(deleteGroupCallMessages).toHaveBeenCalledTimes(1);
      expect(deleteGroupCallMessages).toHaveBeenCalledWith(42, [22]);
    } finally {
      handle.unmount();
      host.remove();
    }
  });
});
