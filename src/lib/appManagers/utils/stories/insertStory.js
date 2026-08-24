import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import StoriesCacheType from '@appManagers/utils/stories/cacheType';
export default function insertStory(array, storyItem, onlyId, cacheType, pinnedToTop) {
    const valueToInsert = onlyId ? storyItem.id : storyItem;
    if (cacheType === StoriesCacheType.Pinned) {
        return insertInDescendSortedArray(array, valueToInsert, (_storyItem) => {
            const storyId = onlyId ? _storyItem : _storyItem.id;
            const pinnedIndex = onlyId ? pinnedToTop.get(storyId) : _storyItem.pinnedIndex;
            return pinnedIndex !== undefined ? 0xFFFFFFFF - pinnedIndex : storyId;
        });
    }
    else if (cacheType === StoriesCacheType.Archive) {
        return insertInDescendSortedArray(array, valueToInsert, onlyId ? (storyId) => storyId : (storyItem) => storyItem.id);
    }
    else {
        return insertInDescendSortedArray(array, valueToInsert, onlyId ? (storyId) => 0xFFFFFFFF - storyId : (storyItem) => 0xFFFFFFFF - storyItem.id);
    }
}
