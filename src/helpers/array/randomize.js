export default function randomize(arr) {
    if (crypto && 'getRandomValues' in crypto) {
        crypto.getRandomValues(arr);
    }
    else {
        throw new Error('NO_SECURE_RANDOM');
    }
    return arr;
}
