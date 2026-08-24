export default function isSameUserId(a, b) {
    return a === undefined ? b === undefined : b !== undefined && String(a) === String(b);
}
