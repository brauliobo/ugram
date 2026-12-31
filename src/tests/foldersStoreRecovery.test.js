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
    const backend = {
        dialogs: {
            getFolderUnreadCount: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () {
                return ({
                    unreadUnmutedCount: 0,
                    unreadCount: 0,
                    unreadMentionsCount: 0
                });
            })),
            getFolder: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return ({ dialogs: [] }); })),
            getFilter: vi.fn((filterId) => __awaiter(void 0, void 0, void 0, function* () { return filters.get(filterId); })),
            isFilterIdAvailable: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return true; })),
            updateDialogFiltersOrder: vi.fn(() => __awaiter(void 0, void 0, void 0, function* () { return undefined; }))
        }
    };
    const rootScope = {
        managers: {
            dialogsStorage: backend.dialogs,
            filtersStorage: backend.dialogs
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
        backend,
        filters,
        listeners,
        rootScope,
        toast: vi.fn(),
        emit(event, payload) {
            return __awaiter(this, void 0, void 0, function* () {
                yield Promise.all((listeners.get(event) || []).map((listener) => listener(payload)));
            });
        }
    };
});
vi.mock('@backend', () => ({ default: mocks.backend }));
vi.mock('@lib/rootScope', () => ({ default: mocks.rootScope }));
vi.mock('@components/toast', () => ({toastNew: mocks.toast}));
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
        mocks.rootScope.managers.dialogsStorage.getFolder.mockImplementation(() => Promise.resolve({dialogs: []}));
        mocks.rootScope.managers.dialogsStorage.getFolderUnreadCount.mockImplementation(() => Promise.resolve({
            unreadUnmutedCount: 0,
            unreadCount: 0,
            unreadMentionsCount: 0
        }));
        mocks.rootScope.managers.filtersStorage.updateDialogFiltersOrder.mockImplementation(() => Promise.resolve());
        mocks.rootScope.getPremium.mockImplementation(() => false);
    });
    it('restores filters after state clear without reloading the tab', () => __awaiter(void 0, void 0, void 0, function* () {
        const allChats = makeFilter(0, 0);
        const firstFolder = makeFilter(2, 2);
        const secondFolder = makeFilter(3, 3);
        for (const filter of [allChats, firstFolder, secondFolder]) {
            mocks.filters.set(filter.id, filter);
        }
        const {foldersSource: store} = yield import('@stores/folders');
        const selectFolder = vi.fn();
        store.setOnClick(() => selectFolder);
        yield store.hydrateFilters([allChats, firstFolder, secondFolder]);
        expect(store.getSnapshot().folderItems.map(({ id }) => id)).toEqual([0, 2, 3]);
        yield mocks.emit('filter_delete', firstFolder);
        yield mocks.emit('filter_delete', secondFolder);
        expect(store.getSnapshot().folderItems.map(({ id }) => id)).toEqual([0]);
        yield store.hydrateFilters([allChats, firstFolder, secondFolder]);
        expect(store.getSnapshot().folderItems.map(({ id }) => id)).toEqual([0, 2, 3]);
        yield mocks.emit('filter_delete', firstFolder);
        yield mocks.emit('filter_delete', secondFolder);
        yield mocks.emit('filter_new', firstFolder);
        yield mocks.emit('filter_new', secondFolder);
        expect(store.getSnapshot().folderItems.map(({ id }) => id)).toEqual([0, 2, 3]);
        expect(mocks.listeners.get('filter_new')).toHaveLength(1);
        expect(mocks.listeners.get('filter_delete')).toHaveLength(1);
    }));
    it('optimistically reorders by id, keeps selection attached, and reconciles omitted ids', () => __awaiter(void 0, void 0, void 0, function* () {
        const filters = [makeFilter(0, 0), makeFilter(2, 2), makeFilter(3, 3), makeFilter(4, 4)];
        filters.forEach((filter) => mocks.filters.set(filter.id, filter));
        const {foldersSource: store} = yield import('@stores/folders');
        yield store.hydrateFilters(filters);
        store.setSelectedFolderId(3);
        const promise = store.requestFolderOrder([0, 3, 2]);
        expect(store.getSnapshot().folderItems.map(({id}) => id)).toEqual([0, 3, 2, 4]);
        expect(store.getSnapshot().selectedFolderId).toBe(3);
        yield promise;
        expect(mocks.rootScope.managers.filtersStorage.updateDialogFiltersOrder).toHaveBeenCalledWith([0, 3, 2, 4]);
        yield mocks.emit('filter_order', [0, 4, 3, 2]);
        expect(store.getSnapshot().folderItems.map(({id}) => id)).toEqual([0, 4, 3, 2]);
    }));
    it('does not roll back a newer order when an older request fails', () => __awaiter(void 0, void 0, void 0, function* () {
        let rejectFirst;
        const first = new Promise((_resolve, reject) => rejectFirst = reject);
        mocks.rootScope.managers.filtersStorage.updateDialogFiltersOrder
            .mockImplementationOnce(() => first)
            .mockResolvedValueOnce(undefined);
        const filters = [makeFilter(0, 0), makeFilter(2, 2), makeFilter(3, 3), makeFilter(4, 4)];
        filters.forEach((filter) => mocks.filters.set(filter.id, filter));
        const {foldersSource: store} = yield import('@stores/folders');
        yield store.hydrateFilters(filters);
        const older = store.requestFolderOrder([0, 3, 2, 4]);
        const newer = store.requestFolderOrder([0, 4, 3, 2]);
        yield newer;
        rejectFirst(new Error('stale'));
        yield older;
        expect(store.getSnapshot().folderItems.map(({id}) => id)).toEqual([0, 4, 3, 2]);
    }));
    it('locks All Chats for standard accounts and lets Premium reorder it', () => __awaiter(void 0, void 0, void 0, function* () {
        const filters = [makeFilter(0, 0), makeFilter(2, 2), makeFilter(3, 3)];
        filters.forEach((filter) => mocks.filters.set(filter.id, filter));
        const {foldersSource} = yield import('@stores/folders');
        yield foldersSource.hydrateFilters(filters);
        foldersSource.applyFolderOrder([3, 0, 2]);
        expect(foldersSource.getSnapshot().folderItems.map(({id}) => id)).toEqual([0, 3, 2]);
        mocks.rootScope.getPremium.mockReturnValue(true);
        foldersSource.applyFolderOrder([3, 0, 2]);
        expect(foldersSource.getSnapshot().folderItems.map(({id}) => id)).toEqual([3, 0, 2]);
    }));
    it('preserves unchanged filter and folder item identity across hydration', () => __awaiter(void 0, void 0, void 0, function* () {
        const filters = [makeFilter(0, 0), makeFilter(2, 2), makeFilter(3, 3)];
        filters.forEach((filter) => mocks.filters.set(filter.id, filter));
        const {foldersSource} = yield import('@stores/folders');
        yield foldersSource.hydrateFilters(filters);
        const firstItems = foldersSource.getSnapshot().folderItems;
        yield foldersSource.hydrateFilters(filters.map((filter) => structuredClone(filter)));
        const secondItems = foldersSource.getSnapshot().folderItems;
        expect(secondItems[1]).toBe(firstItems[1]);
        expect(secondItems[1].filter).toBe(filters[1]);
    }));
    it('ignores stale hydration and initializes event listeners once', () => __awaiter(void 0, void 0, void 0, function* () {
        const oldFilter = makeFilter(2, 2);
        const newFilter = makeFilter(3, 3);
        mocks.filters.set(oldFilter.id, oldFilter);
        mocks.filters.set(newFilter.id, newFilter);
        let resolveOldFolder;
        mocks.rootScope.managers.dialogsStorage.getFolder.mockImplementation((id) => id === oldFilter.id ?
            new Promise((resolve) => resolveOldFolder = resolve) : Promise.resolve({dialogs: []}));
        const {foldersSource} = yield import('@stores/folders');
        const oldHydration = foldersSource.hydrateFilters([oldFilter]);
        yield foldersSource.hydrateFilters([newFilter]);
        resolveOldFolder({dialogs: []});
        yield oldHydration;
        expect(foldersSource.getSnapshot().folderItems.map(({id}) => id)).toEqual([3]);
        yield foldersSource.hydrateFilters([newFilter]);
        expect(mocks.listeners.get('filter_new')).toHaveLength(1);
    }));
    it('rolls back the latest failed order and refreshes notifications from events', () => __awaiter(void 0, void 0, void 0, function* () {
        const filters = [makeFilter(0, 0), makeFilter(2, 2), makeFilter(3, 3)];
        filters.forEach((filter) => mocks.filters.set(filter.id, filter));
        const {foldersSource} = yield import('@stores/folders');
        yield foldersSource.hydrateFilters(filters);
        mocks.rootScope.managers.filtersStorage.updateDialogFiltersOrder.mockRejectedValueOnce(new Error('offline'));
        expect(yield foldersSource.requestFolderOrder([0, 3, 2])).toBe(false);
        expect(foldersSource.getSnapshot().folderItems.map(({id}) => id)).toEqual([0, 2, 3]);
        expect(mocks.toast).toHaveBeenCalledWith({langPackKey: 'Error.AnError'});
        mocks.rootScope.managers.dialogsStorage.getFolderUnreadCount.mockResolvedValueOnce({
            unreadUnmutedCount: 4,
            unreadCount: 4,
            unreadMentionsCount: 0
        });
        yield mocks.emit('folder_unread', filters[1]);
        expect(foldersSource.getSnapshot().folderItems[1].notifications).toEqual({count: 4, muted: false});
    }));
    it('skips emitting new folderItems on unchanged folder_unread, hydrateFilters, and order updates', () => __awaiter(void 0, void 0, void 0, function* () {
        const filters = [makeFilter(0, 0), makeFilter(2, 2), makeFilter(3, 3)];
        filters.forEach((filter) => mocks.filters.set(filter.id, filter));
        const {foldersSource} = yield import('@stores/folders');
        yield foldersSource.hydrateFilters(filters);
        const beforeItems = foldersSource.getSnapshot().folderItems;
        const listener = vi.fn();
        foldersSource.subscribe(listener);

        yield mocks.emit('folder_unread', filters[1]);
        yield foldersSource.hydrateFilters(filters.map((filter) => structuredClone(filter)));
        foldersSource.applyFolderOrder([0, 2, 3]);
        foldersSource.setSelectedFolderId(0);

        expect(listener).not.toHaveBeenCalled();
        expect(foldersSource.getSnapshot().folderItems).toBe(beforeItems);
    }));
});
export {};
