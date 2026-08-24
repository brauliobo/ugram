import AppUgramManager from '@/ugram/appManagers/appUgramManager';

describe('AppUgramManager folder order persistence', () => {
    it('stores local filters at absolute positions in the combined order', async() => {
        const filters = [{id: 1001, localId: 9}, {id: 1002, localId: 10}];
        const manager = Object.assign(Object.create(AppUgramManager.prototype), {
            getLocalDialogFilters: vi.fn(() => Promise.resolve(filters)),
            updateLocalDialogFilter: vi.fn(() => Promise.resolve())
        });
        await manager.updateLocalDialogFiltersOrder([0, 1, 2, 1002, 3, 1001]);
        expect(filters.map(({id, localId}) => [id, localId])).toEqual([[1001, 5], [1002, 3]]);
        expect(manager.updateLocalDialogFilter).toHaveBeenCalledTimes(2);
    });
});
