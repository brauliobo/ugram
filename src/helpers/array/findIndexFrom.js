export default function findIndexFrom(arr, predicate, i = 0) {
    for (const length = arr.length; i < length; ++i) {
        if (predicate(arr[i], i, arr)) {
            return i;
        }
    }
    return -1;
}
