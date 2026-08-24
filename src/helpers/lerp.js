/**
 * Linear interpolation between two values.
 */
export function lerp(min, max, progress) {
    return min + (max - min) * progress;
}
/**
 * Linear interpolation between two arrays of values.
 */
export function lerpArray(min, max, progress) {
    return min.map((start, index) => start + (max[index] - start) * progress);
}
