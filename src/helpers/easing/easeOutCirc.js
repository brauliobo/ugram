export default function easeOutCirc(t, b, c, d) {
    return t >= d ? b + c : easeOutCircApply(t / d, c) + b;
}
export function easeOutCircApply(v, c) {
    return c * Math.sqrt(1 - --v * v);
}
