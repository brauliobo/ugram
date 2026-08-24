export default function rotateArray(array, n) {
    const front = array.slice(n);
    const back = array.slice(0, n);
    return front.concat(back);
}
