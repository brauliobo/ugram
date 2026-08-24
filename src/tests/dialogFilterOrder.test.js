import {DialogFilterOrderWriter, getCanonicalDialogFilterOrder, getServerDialogFilterOrder, mergeServerDialogFilterOrder} from '@lib/storages/dialogFilterOrder';

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return {promise, resolve, reject};
}

describe('dialog filter order persistence', () => {
    it('builds a complete mixed order, excludes Archive from server writes, and locks All Chats', () => {
        const current = [0, 1, 2, 1001, 3];
        expect(getCanonicalDialogFilterOrder(current, [3, 1001, 2], false)).toEqual([0, 1, 3, 1001, 2]);
        expect(getCanonicalDialogFilterOrder(current, [3, 0, 1001, 2], true)).toEqual([1, 3, 0, 1001, 2]);
        expect(getServerDialogFilterOrder([0, 1, 3, 1001, 2], (id) => id >= 1000)).toEqual([0, 3, 2]);
    });

    it('reconciles server-only updates without losing absolute local positions', () => {
        expect(mergeServerDialogFilterOrder(
            [0, 1, 2, 1001, 3, 1002, 4],
            [0, 4, 2, 3],
            (id) => id >= 1000,
            false
        )).toEqual([0, 1, 4, 1001, 2, 1002, 3]);
    });

    it('serializes writes, coalesces queued revisions, and does not roll back stale failures', async() => {
        const first = deferred();
        const writes = vi.fn((order) => order[0] === 2 ? first.promise : Promise.resolve());
        const rollbacks = [];
        const writer = new DialogFilterOrderWriter(writes);
        const requestA = writer.enqueue([2, 3], [3, 2], (order) => rollbacks.push(order));
        const requestB = writer.enqueue([3, 2], [2, 3], (order) => rollbacks.push(order));
        const requestC = writer.enqueue([4, 3, 2], [3, 2, 4], (order) => rollbacks.push(order));
        first.reject(new Error('stale'));
        await expect(requestA).rejects.toThrow('stale');
        await expect(requestB).resolves.toEqual([4, 3, 2]);
        await expect(requestC).resolves.toEqual([4, 3, 2]);
        expect(writes.mock.calls.map(([order]) => order)).toEqual([[2, 3], [4, 3, 2]]);
        expect(rollbacks).toEqual([]);
    });

    it('rolls back the latest failed revision only', async() => {
        const writer = new DialogFilterOrderWriter(() => Promise.reject(new Error('latest')));
        const rollback = vi.fn();
        await expect(writer.enqueue([3, 2], [2, 3], rollback)).rejects.toThrow('latest');
        expect(rollback).toHaveBeenCalledWith([2, 3]);
    });
});
