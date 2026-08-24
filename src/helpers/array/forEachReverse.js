export default function forEachReverse(array, callback) {
    for (let length = array.length, i = length - 1; i >= 0; --i) {
        callback(array[i], i, array);
    }
}
;
