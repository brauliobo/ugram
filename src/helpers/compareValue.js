import compareLong from '@helpers/long/compareLong';
export default function compareValue(val1, val2) {
    if (val1.toExponential) {
        const diff = val1 - val2;
        return diff < 0 ? -1 : (diff > 0 ? 1 : 0);
    }
    return compareLong(val1, val2);
}
