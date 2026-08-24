export default function easeOutQuad(t, b, c, d) {
    return t >= d ? b + c : easeOutQuadApply(t / d, c) + b;
}
export function easeOutQuadApply(v, c) {
    return -c * v * (v - 2);
}
