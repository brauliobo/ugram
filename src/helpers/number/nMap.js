/**
 * Maps value from a range [fromMin, fromMax] to another range [toMin, toMax]
 */
export default function nMap(value, fromMin, fromMax, toMin, toMax) {
    return ((value - fromMin) / (fromMax - fromMin)) * (toMax - toMin) + toMin;
}
