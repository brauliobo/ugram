// https://spicyyoghurt.com/tools/easing-functions
export default function easeOutExpo(t, b, c, d) {
    return t >= d ? b + c : easeOutExpoApply(t / d, c) + b;
}
export function easeOutExpoApply(v, c) {
    return c * (-Math.pow(2, -10 * v) + 1);
}
