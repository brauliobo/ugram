import getUnsafeRandomInt from '@helpers/number/getUnsafeRandomInt';
export function randomItem(arr) {
    return arr[getUnsafeRandomInt(0, arr.length - 1)];
}
export function randomItemExcept(arr, except) {
    const idx = arr.indexOf(except);
    if (idx === -1)
        return randomItem(arr);
    let num = getUnsafeRandomInt(0, arr.length - 1);
    if (num === idx) {
        num = idx + (Math.random() < 0.5 ? -1 : 1);
        if (num < 0)
            num = arr.length - 1;
        else if (num >= arr.length)
            num = 0;
    }
    return arr[num];
}
