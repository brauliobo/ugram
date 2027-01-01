import SlicedArray, { SliceEnd } from '@helpers/slicedArray';
export function historyStorageFactory(keyForOptions) {
  return (options) => createHistoryStorage(typeof options === 'string' ? options : keyForOptions(options));
}

export default function createHistoryStorage(key) {
    const type = key.split('_')[0];
    const historyStorage = {
        history: new SlicedArray(),
        type,
        key,
        count: null,
        _maxId: undefined,
        get maxId() {
            const maxId = historyStorage._maxId;
            if (maxId) {
                return maxId;
            }
            const first = historyStorage.history.first;
            if (first.isEnd(SliceEnd.Bottom)) {
                return first[0];
            }
        }
    };
    return historyStorage;
}
export function createHistoryStorageSearchSlicedArray() {
    const slicedArray = new SlicedArray();
    slicedArray.insertSlice = (slice) => {
        slicedArray.first.push(...slice);
        return slicedArray.first;
    };
    slicedArray.findOffsetInSlice = (offsetId, slice) => {
        const index = slice.indexOf(offsetId);
        if (index !== -1) {
            return {
                slice,
                offset: index + 1
            };
        }
    };
    return slicedArray;
}
