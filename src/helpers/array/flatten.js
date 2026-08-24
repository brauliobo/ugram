export default function flatten(arr) {
    return arr.reduce((acc, val) => (acc.push(...val), acc), []);
}
