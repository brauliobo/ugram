import {getForumTopicOrderFromRows, mergeForumTopicOrder, moveForumTopicByOffset, moveForumTopicToEdge} from '@components/forumTab/forumTopicReorder';

describe('forumTopicReorder', () => {
    it('keeps unloaded pinned topics when merging a visible suborder', () => {
        expect(mergeForumTopicOrder([1, 2, 3, 4], [3, 1])).toEqual([3, 2, 1, 4]);
    });

    it('appends topics that became pinned after the local order was read', () => {
        expect(mergeForumTopicOrder([1, 2], [2, 5, 1])).toEqual([2, 1, 5]);
    });

    it('moves topics with bounded keyboard offsets and edges', () => {
        expect(moveForumTopicByOffset([1, 2, 3], 2, -1)).toEqual([2, 1, 3]);
        expect(moveForumTopicByOffset([1, 2, 3], 1, -1)).toEqual([1, 2, 3]);
        expect(moveForumTopicToEdge([1, 2, 3], 2, 'start')).toEqual([2, 1, 3]);
        expect(moveForumTopicToEdge([1, 2, 3], 2, 'end')).toEqual([1, 3, 2]);
    });

    it('reads only pinned topic rows', () => {
        const rows = [
            {dataset: {threadId: '9'}},
            {dataset: {threadId: '4'}},
            {dataset: {threadId: 'invalid'}}
        ];
        expect(getForumTopicOrderFromRows(rows, [4, 7])).toEqual([4]);
    });
});
