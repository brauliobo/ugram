var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { describe, expect, it, vi } from 'vitest';
import '@helpers/peerIdPolyfill';
import { createAdminRecentActionsController } from '@components/vueTabs/adminRecentActionsModel';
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
function makeManagers(logs = [makeLog(1)]) {
    return ((__m) => { mockBackend({chats: {...__m.appChatsManager}, profile: {...__m.appProfileManager}}); return __m; })({
        appChatsManager: {
            getAdminLogs: vi.fn().mockResolvedValue({ items: logs })
        },
        appProfileManager: {
            getChannelParticipants: vi.fn().mockResolvedValue({
                count: 1,
                participants: [{
                        _: 'channelParticipantAdmin',
                        user_id: 10
                    }]
            })
        }
    });
}
const payload = {
    channelId: 100,
    isBroadcast: false
};
describe('createAdminRecentActionsController', () => {
    it('loads, toggles, and resets recent actions through the manager boundary', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = makeManagers();
        const controller = createAdminRecentActionsController({ payload, managers });
        yield controller.load();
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
    }));
    it('builds committed search, flag, and admin filters before reloading', () => __awaiter(void 0, void 0, void 0, function* () {
        const managers = makeManagers();
        const controller = createAdminRecentActionsController({ payload, managers });
        yield controller.load();
        yield controller.openFilters();
        controller.setSearch('invite');
        controller.toggleFlag('delete');
        controller.toggleAdmin(10..toPeerId());
        yield controller.applyFilters();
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
        yield controller.resetFilters();
        expect(controller.getSnapshot().committedFilters).toBeNull();
        expect(controller.getSnapshot().draft.selectedAdmins).toEqual([10].map((id) => id.toPeerId()));
        controller.dispose();
    }));
    it('paginates in order, removes overlap, and stops at the end', () => __awaiter(void 0, void 0, void 0, function* () {
        const firstPage = Array.from({length: 30}, (_, index) => makeLog(index + 1));
        const managers = makeManagers();
        managers.appChatsManager.getAdminLogs
            .mockResolvedValueOnce({items: firstPage})
            .mockResolvedValueOnce({items: [makeLog(30), makeLog(31)]});
        const controller = createAdminRecentActionsController({payload, managers});
        yield controller.load();
        yield controller.fetchMore();
        const snapshot = controller.getSnapshot();
        expect(snapshot.logs.map(({id}) => id)).toEqual(Array.from({length: 31}, (_, index) => index + 1));
        expect(snapshot.reachedEnd).toBe(true);
        yield controller.fetchMore();
        expect(managers.appChatsManager.getAdminLogs).toHaveBeenCalledTimes(2);
        controller.dispose();
    }));
});
