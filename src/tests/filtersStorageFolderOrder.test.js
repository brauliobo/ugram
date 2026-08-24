import FiltersStorage from '@lib/storages/filters';

function filter(id, localId) {
    return {id, localId};
}

function createStorage(options = {}) {
    const localIds = new Set([1001, 1002]);
    const storage = Object.assign(Object.create(FiltersStorage.prototype), {
        filtersArr: [filter(0, 0), filter(1, 1), filter(2, 2), filter(1001, 3), filter(3, 4), filter(1002, 5)],
        rootScope: {getPremium: vi.fn(() => !!options.premium)},
        appUgramManager: {
            isLocalDialogFilterId: vi.fn((id) => localIds.has(id)),
            updateLocalDialogFiltersOrder: vi.fn(() => options.localWrite || Promise.resolve())
        },
        apiManager: {
            invokeApi: vi.fn(() => options.serverWrite || Promise.resolve())
        },
        applyDialogFilterOrder: vi.fn()
    });
    return storage;
}

describe('FiltersStorage folder ordering', () => {
    it('does not let an older server event overwrite the pending optimistic order', () => {
        const storage = new FiltersStorage();
        storage.pendingDialogFilterOrder = [0, 1, 3, 2];
        storage.applyDialogFilterOrder = vi.fn();
        storage.onUpdateDialogFilterOrder({order: [0, 2, 3]});
        expect(storage.applyDialogFilterOrder).toHaveBeenCalledWith([0, 1, 3, 2]);
    });

    it('optimistically applies one canonical mixed order and persists full local positions', async() => {
        const storage = createStorage();
        await storage.updateDialogFiltersOrder([0, 3, 1002, 2, 1001]);
        expect(storage.applyDialogFilterOrder).toHaveBeenCalledWith([0, 1, 3, 1002, 2, 1001]);
        expect(storage.appUgramManager.updateLocalDialogFiltersOrder).toHaveBeenCalledWith([0, 1, 3, 1002, 2, 1001]);
        expect(storage.apiManager.invokeApi).toHaveBeenCalledWith('messages.updateDialogFiltersOrder', {
            order: [0, 3, 2]
        });
    });

    it('keeps All Chats fixed for non-Premium and lets Premium move it', async() => {
        const standard = createStorage();
        await standard.updateDialogFiltersOrder([3, 0, 2, 1001, 1002]);
        expect(standard.applyDialogFilterOrder).toHaveBeenCalledWith([0, 1, 3, 2, 1001, 1002]);
        const premium = createStorage({premium: true});
        await premium.updateDialogFiltersOrder([3, 0, 2, 1001, 1002]);
        expect(premium.applyDialogFilterOrder).toHaveBeenCalledWith([1, 3, 0, 2, 1001, 1002]);
    });

    it('rolls back the latest failed manager write', async() => {
        const storage = createStorage({serverWrite: Promise.reject(new Error('offline'))});
        await expect(storage.updateDialogFiltersOrder([0, 3, 2, 1001, 1002])).rejects.toThrow('offline');
        expect(storage.applyDialogFilterOrder).toHaveBeenLastCalledWith([0, 1, 2, 1001, 3, 1002]);
        expect(storage.appUgramManager.updateLocalDialogFiltersOrder).toHaveBeenLastCalledWith([0, 1, 2, 1001, 3, 1002]);
    });
});
