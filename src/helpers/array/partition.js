export default function partition(arr, callback) {
    const good = [], bad = [];
    for (let i = 0, length = arr.length; i < length; ++i) {
        const item = arr[i];
        (callback(item, i, arr) ? good : bad).push(item);
    }
    return [good, bad];
}
