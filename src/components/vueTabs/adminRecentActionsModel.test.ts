import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import type {AdminRecentActionsManagers} from '@components/vueTabs/adminRecentActionsModel';
import {
  createAdminRecentActionsController,
  type AdminRecentActionsPayload
} from '@components/vueTabs/adminRecentActionsModel';

function makeLog(id: number) {
  return {
    _: 'channelAdminLogEvent',
    id,
    date: id,
    user_id: 10,
    action: {
      _: 'channelAdminLogEventActionToggleInvites',
      new_value: true
    }
  } as any;
}

function makeManagers(logs = [makeLog(1)]): AdminRecentActionsManagers {
  return {
    appChatsManager: {
      getAdminLogs: vi.fn().mockResolvedValue({items: logs})
    } as unknown as AdminRecentActionsManagers['appChatsManager'],
    appProfileManager: {
      getChannelParticipants: vi.fn().mockResolvedValue({
        count: 1,
        participants: [{
          _: 'channelParticipantAdmin',
          user_id: 10
        }]
      })
    } as unknown as AdminRecentActionsManagers['appProfileManager']
  };
}

const payload: AdminRecentActionsPayload = {
  channelId: 100 as ChatId,
  isBroadcast: false
};

describe('createAdminRecentActionsController', () => {
  it('loads, toggles, and resets recent actions through the manager boundary', async() => {
    const managers = makeManagers();
    const controller = createAdminRecentActionsController({payload, managers});

    await controller.load();

    expect(managers.appChatsManager.getAdminLogs).toHaveBeenCalledWith(expect.objectContaining({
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
    const managers = makeManagers();
    const controller = createAdminRecentActionsController({payload, managers});

    await controller.load();
    await controller.openFilters();
    controller.setSearch('invite');
    controller.toggleFlag('delete');
    controller.toggleAdmin((10 as UserId).toPeerId());
    await controller.applyFilters();

    const snapshot = controller.getSnapshot();
    const calls = vi.mocked(managers.appChatsManager.getAdminLogs).mock.calls;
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
    expect(controller.getSnapshot().draft.selectedAdmins).toEqual([10 as UserId].map((id) => id.toPeerId()));

    controller.dispose();
  });
});
