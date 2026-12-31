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
function managers(filters, suggested = []) {
    return ((__m) => { mockBackend({dialogs: {...__m.filtersStorage, ...__m.dialogsStorage}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, session: {...__m.apiManager, ...(__m.apiManager?.getBaseDcId ? {getPrimaryEndpointId: __m.apiManager.getBaseDcId} : {})}}); return __m; })({
        filtersStorage: {
            getDialogFilters: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return filters; })),
            getSuggestedDialogsFilters: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return suggested; })),
            createDialogFilter: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; })),
            updateDialogFiltersOrder: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return undefined; }))
        },
        dialogsStorage: {
            getFolderDialogs: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return [{ peerId: 10 }, { peerId: -20 }]; }))
        },
        appPeersManager: {
            isAnyGroup: vi.fn((peerId) => __awaiter(this, void 0, void 0, function* () { return peerId === -20; })),
            isBroadcast: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return false; }))
        },
        apiManager: {
            getLimit: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return 5; }))
        }
    });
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
    it('loads folders, adds a suggestion, and applies a manager-backed order', () => __awaiter(void 0, void 0, void 0, function* () {
        const filters = [folder(0, 'All'), folder(7, 'Work')];
        const suggested = [{
                _: 'dialogFilterSuggested',
                filter: folder(8, 'Suggested'),
                description: 'Recommended'
            }];
        const folderManagers = managers(filters, suggested);
        const controller = createChatFoldersController({ payload: { filters }, managers: folderManagers });
        yield controller.load();
        expect(controller.getSnapshot().folders.map(({ filter }) => filter.id)).toEqual([0, 7]);
        expect(folderManagers.dialogsStorage.getFolderDialogs).toHaveBeenCalledWith(7);
        expect(controller.getSnapshot().suggested.map(({ filter }) => filter.id)).toEqual([8]);
        yield expect(controller.addSuggested(8)).resolves.toBe(true);
        expect(folderManagers.filtersStorage.createDialogFilter).toHaveBeenCalledWith(expect.objectContaining({ id: 8 }), true);
        expect(controller.getSnapshot().suggested).toHaveLength(0);
        yield controller.commitOrder([7, 0]);
        expect(controller.getSnapshot().folders.map(({ filter }) => filter.id)).toEqual([7, 0]);
        expect(folderManagers.filtersStorage.updateDialogFiltersOrder).toHaveBeenCalledWith([7, 0]);
        folderManagers.filtersStorage.updateDialogFiltersOrder.mockClear();
        controller.applyOrder([0, 7]);
        expect(folderManagers.filtersStorage.updateDialogFiltersOrder).not.toHaveBeenCalled();
        controller.dispose();
    }));
});
