import {mergeKeyedSuborder, moveKeyedItem, moveKeyedItemByOffset, normalizeKeyedOrder} from '@helpers/array/keyedOrder';

describe('keyed order', () => {
    it('deduplicates known ids and appends concurrently added ids in authoritative order', () => {
        expect(normalizeKeyedOrder([0, 2, 3, 4], [3, 3, 2, 99])).toEqual([3, 2, 0, 4]);
    });

    it('keeps excluded and locked ids out of requested movement', () => {
        expect(normalizeKeyedOrder([0, 1, 2, 3], [3, 0, 1, 2], {
            excludedIds: [1],
            lockedIds: [0]
        })).toEqual([0, 3, 2]);
    });

    it('reorders a keyed subset without moving omitted local ids', () => {
        expect(mergeKeyedSuborder([0, 2, 1001, 3, 1002, 4], [0, 4, 2, 3])).toEqual([0, 4, 1001, 2, 1002, 3]);
    });

    it('moves before, after, and to boundaries while respecting locked ids', () => {
        expect(moveKeyedItem([0, 2, 3], 3, 2)).toEqual([0, 3, 2]);
        expect(moveKeyedItemByOffset([0, 2, 3], 2, 1)).toEqual([0, 3, 2]);
        expect(moveKeyedItem([0, 2, 3], 3, 'start', {lockedIds: [0]})).toEqual([0, 3, 2]);
        expect(moveKeyedItem([0, 2, 3], 0, 'end', {lockedIds: [0]})).toEqual([0, 2, 3]);
    });
});
