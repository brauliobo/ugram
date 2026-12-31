import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {createAdminRecentActionsController} from '@components/vueTabs/adminRecentActionsModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function makeLog(id) {
  return {
    _: 'channelAdminLogEvent',
    id,
    date: id,
    user_id: 10,
    action: {
      _: 'channelAdminLogEventActionToggleInvites',
      new_value: true
    }
  };
}

function setupServices(logs = [makeLog(1)]) {
  const chats = {
    getAdminLogs: vi.fn().mockResolvedValue({items: logs})
  };
  const profile = {
    getChannelParticipants: vi.fn().mockResolvedValue({
      count: 1,
      participants: [{
        _: 'channelParticipantAdmin',
        user_id: 10
      }]
    })
  };
  mockBackend({chats, profile});
  return {chats, profile};
}

const payload = {
  channelId: 100,
  isBroadcast: false
};

describe('createAdminRecentActionsController', () => {
  it('loads, toggles, and resets recent actions through the backend boundary', async() => {
    const {chats} = setupServices();
    const controller = createAdminRecentActionsController({payload});
    await controller.load();
    expect(chats.getAdminLogs).toHaveBeenCalledWith(expect.objectContaining({
      channelId: payload.channelId,
      limit: 30,
      offsetId: undefined
    }));
    expect(controller.getSnapshot().isReady).toBe(true);
    expect(controller.getSnapshot().logs).toHaveLength(1);
    const log = controller.getSnapshot().logs[0];
    expect(controller.isLogExpanded(log)).toBe(true);
    controller.toggleLog(log);
    expect(controller.isLogExpanded(log)).toBe(false);
    controller.toggleAll();
    expect(controller.isLogExpanded(log)).toBe(true);
    controller.dispose();
  });

  it('builds committed search, flag, and admin filters before reloading', async() => {
    const {chats} = setupServices();
    const controller = createAdminRecentActionsController({payload});
    await controller.load();
    await controller.openFilters();
    controller.setSearch('invite');
    controller.toggleFlag('delete');
    controller.toggleAdmin(10..toPeerId());
    await controller.applyFilters();
    const snapshot = controller.getSnapshot();
    const calls = vi.mocked(chats.getAdminLogs).mock.calls;
    const lastCall = calls[calls.length - 1][0];
    expect(snapshot.committedFilters).toEqual(expect.objectContaining({
      search: 'invite',
      admins: []
    }));
    expect(lastCall.search).toBe('invite');
    expect(lastCall.admins).toEqual([]);
    expect(lastCall.flags).not.toHaveProperty('delete');
    expect(lastCall.flags).toHaveProperty('join', true);
    expect(snapshot.filtersOpen).toBe(false);
    await controller.resetFilters();
    expect(controller.getSnapshot().committedFilters).toBeNull();
    expect(controller.getSnapshot().draft.selectedAdmins).toEqual([10].map((id) => id.toPeerId()));
    controller.dispose();
  });

  it('paginates in order, removes overlap, and stops at the end', async() => {
    const firstPage = Array.from({length: 30}, (_, index) => makeLog(index + 1));
    const {chats} = setupServices();
    chats.getAdminLogs
      .mockResolvedValueOnce({items: firstPage})
      .mockResolvedValueOnce({items: [makeLog(30), makeLog(31)]});
    const controller = createAdminRecentActionsController({payload});
    await controller.load();
    await controller.fetchMore();
    const snapshot = controller.getSnapshot();
    expect(snapshot.logs.map(({id}) => id)).toEqual(Array.from({length: 31}, (_, index) => index + 1));
    expect(snapshot.reachedEnd).toBe(true);
    await controller.fetchMore();
    expect(chats.getAdminLogs).toHaveBeenCalledTimes(2);
    controller.dispose();
  });
});
