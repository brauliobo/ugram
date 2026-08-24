export default function easeOutCubic(t, b, c, d) {
    return t >= d ? b + c : easeOutCubicApply(t / d, c) + b;
}
export function easeOutCubicApply(v, c) {
    return c * (--v * v * v + 1);
}
