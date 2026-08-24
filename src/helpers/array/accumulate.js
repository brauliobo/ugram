export default function accumulate(arr, initialValue) {
    return arr.reduce((acc, value) => acc + value, initialValue);
}
