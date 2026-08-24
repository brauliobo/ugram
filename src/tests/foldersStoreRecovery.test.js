var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
const mocks = vi.hoisted(() => {
    const filters = new Map();
    const listeners = new Map();
    const rootScope = {
        managers: {
            dialogsStorage: {
                getFolderUnreadCount: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () {
                    return ({
                        unreadUnmutedCount: 0,
                        unreadCount: 0,
                        unreadMentionsCount: 0
                    });
                })),
                getFolder: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return ({ dialogs: [] }); }))
            },
            filtersStorage: {
                getFilter: vi.fn((filterId) => __awaiter(void 0, void 0, void 0, function* () { return filters.get(filterId); })),
                isFilterIdAvailable: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; })),
                updateDialogFiltersOrder: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }))
            }
        },
        getPremium: vi.fn(() => false),
        addEventListener: vi.fn((event, listener) => {
            const eventListeners = listeners.get(event) || [];
            eventListeners.push(listener);
            listeners.set(event, eventListeners);
        }),
        dispatchEvent: vi.fn()
    };
    return {
        filters,
        listeners,
        rootScope,
        emit(event, payload) {
            return __awaiter(this, void 0, void 0, function* () {
                yield Promise.all((listeners.get(event) || []).map((listener) => listener(payload)));
            });
        }
    };
});
vi.mock('@lib/rootScope', () => ({ default: mocks.rootScope }));
function makeFilter(id, localId) {
    return {
        _: 'dialogFilter',
        pFlags: {},
        id,
        title: { _: 'textWithEntities', text: `Folder ${id}`, entities: [] },
        pinned_peers: [],
        include_peers: [],
        exclude_peers: [],
        pinnedPeerIds: [],
        includePeerIds: [],
        excludePeerIds: [],
        localId
    };
}
describe('folders store recovery', () => {
    beforeEach(() => {
        vi.resetModules();
        vi.clearAllMocks();
        mocks.filters.clear();
        mocks.listeners.clear();
    });
    it('restores filters after state clear without reloading the tab', () => __awaiter(void 0, void 0, void 0, function* () {
        const allChats = makeFilter(0, 0);
        const firstFolder = makeFilter(2, 2);
        const secondFolder = makeFilter(3, 3);
        for (const filter of [allChats, firstFolder, secondFolder]) {
            mocks.filters.set(filter.id, filter);
        }
        const useFolders = (yield import('@stores/folders')).default;
        const store = useFolders();
        const selectFolder = vi.fn();
        store.setOnClick(() => selectFolder);
        yield store.hydrateFilters([allChats, firstFolder, secondFolder]);
        expect(store.folderItems.map(({ id }) => id)).toEqual([0, 2, 3]);
        yield mocks.emit('filter_delete', firstFolder);
        yield mocks.emit('filter_delete', secondFolder);
        expect(store.folderItems.map(({ id }) => id)).toEqual([0]);
        yield store.hydrateFilters([allChats, firstFolder, secondFolder]);
        expect(store.folderItems.map(({ id }) => id)).toEqual([0, 2, 3]);
        yield mocks.emit('filter_delete', firstFolder);
        yield mocks.emit('filter_delete', secondFolder);
        yield mocks.emit('filter_new', firstFolder);
        yield mocks.emit('filter_new', secondFolder);
        expect(store.folderItems.map(({ id }) => id)).toEqual([0, 2, 3]);
        expect(mocks.listeners.get('filter_new')).toHaveLength(1);
        expect(mocks.listeners.get('filter_delete')).toHaveLength(1);
    }));
    it('optimistically reorders by id, keeps selection attached, and reconciles omitted ids', () => __awaiter(void 0, void 0, void 0, function* () {
        const filters = [makeFilter(0, 0), makeFilter(2, 2), makeFilter(3, 3), makeFilter(4, 4)];
        filters.forEach((filter) => mocks.filters.set(filter.id, filter));
        const store = (yield import('@stores/folders')).default();
        yield store.hydrateFilters(filters);
        store.setSelectedFolderId(3);
        const promise = store.requestFolderOrder([0, 3, 2]);
        expect(store.folderItems.map(({id}) => id)).toEqual([0, 3, 2, 4]);
        expect(store.selectedFolderId()).toBe(3);
        yield promise;
        expect(mocks.rootScope.managers.filtersStorage.updateDialogFiltersOrder).toHaveBeenCalledWith([0, 3, 2, 4]);
        yield mocks.emit('filter_order', [0, 4, 3, 2]);
        expect(store.folderItems.map(({id}) => id)).toEqual([0, 4, 3, 2]);
    }));
    it('does not roll back a newer order when an older request fails', () => __awaiter(void 0, void 0, void 0, function* () {
        let rejectFirst;
        const first = new Promise((_resolve, reject) => rejectFirst = reject);
        mocks.rootScope.managers.filtersStorage.updateDialogFiltersOrder
            .mockImplementationOnce(() => first)
            .mockResolvedValueOnce(undefined);
        const filters = [makeFilter(0, 0), makeFilter(2, 2), makeFilter(3, 3), makeFilter(4, 4)];
        filters.forEach((filter) => mocks.filters.set(filter.id, filter));
        const store = (yield import('@stores/folders')).default();
        yield store.hydrateFilters(filters);
        const older = store.requestFolderOrder([0, 3, 2, 4]);
        const newer = store.requestFolderOrder([0, 4, 3, 2]);
        yield newer;
        rejectFirst(new Error('stale'));
        yield older;
        expect(store.folderItems.map(({id}) => id)).toEqual([0, 4, 3, 2]);
    }));
});
export {};
