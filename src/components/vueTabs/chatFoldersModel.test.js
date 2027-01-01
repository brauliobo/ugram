var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createChatFoldersController, getFolderSummary } from '@components/vueTabs/chatFoldersModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
function folder(id, title, pFlags = {}) {
    return {
        _: 'dialogFilter',
        id,
        title: { _: 'textWithEntities', text: title, entities: [] },
        pFlags,
        pinned_peers: [],
        include_peers: [{ _: 'inputPeerUser', user_id: 10, access_hash: 1 }],
        exclude_peers: [],
        pinnedPeerIds: [],
        includePeerIds: [10],
        excludePeerIds: []
    };
}
function setupServices(filters, suggested = []) {
    const services = {
        dialogs: {
            getDialogFilters: vi.fn(async() => filters),
            getSuggestedDialogsFilters: vi.fn(async() => suggested),
            createDialogFilter: vi.fn(async() => undefined),
            updateDialogFiltersOrder: vi.fn(async() => undefined),
            getFolderDialogs: vi.fn(async() => [{ peerId: 10 }, { peerId: -20 }])
        },
        peers: {
            get: vi.fn(async(peerId) => peerId === -20 ? ({_: 'chat', id: 20, pFlags: {}}) : ({_: 'user', id: peerId, pFlags: {}}))
        },
        session: {
            getLimits: vi.fn(async() => ({folders: 5}))
        }
    };
    mockBackend(services);
    return services;
}
describe('chatFoldersModel', () => {
    it('summarizes one category and counted folder dialogs', () => {
        expect(getFolderSummary(folder(7, 'Contacts', { contacts: true }))).toEqual([{ key: 'FilterAllContacts' }]);
        expect(getFolderSummary(folder(7, 'Chats'), { chats: 2, channels: 1, groups: 3 })).toEqual([
            { key: 'Chats', args: [2] },
            { key: 'Channels', args: [1] },
            { key: 'Groups', args: [3] }
        ]);
    });
    it('loads folders, adds a suggestion, and applies a service-backed order', async() => {
        const filters = [folder(0, 'All'), folder(7, 'Work')];
        const suggested = [{
            _: 'dialogFilterSuggested',
            filter: folder(8, 'Suggested'),
            description: 'Recommended'
        }];
        const services = setupServices(filters, suggested);
        const controller = createChatFoldersController({ payload: { filters } });
        await controller.load();
        expect(controller.getSnapshot().folders.map(({ filter }) => filter.id)).toEqual([0, 7]);
        expect(services.dialogs.getFolderDialogs).toHaveBeenCalledWith(7);
        expect(controller.getSnapshot().suggested.map(({ filter }) => filter.id)).toEqual([8]);
        await expect(controller.addSuggested(8)).resolves.toBe(true);
        expect(services.dialogs.createDialogFilter).toHaveBeenCalledWith(expect.objectContaining({ id: 8 }), true);
        expect(controller.getSnapshot().suggested).toHaveLength(0);
        await controller.commitOrder([7, 0]);
        expect(controller.getSnapshot().folders.map(({ filter }) => filter.id)).toEqual([7, 0]);
        expect(services.dialogs.updateDialogFiltersOrder).toHaveBeenCalledWith([7, 0]);
        services.dialogs.updateDialogFiltersOrder.mockClear();
        controller.applyOrder([0, 7]);
        expect(services.dialogs.updateDialogFiltersOrder).not.toHaveBeenCalled();
        controller.dispose();
    });
});
