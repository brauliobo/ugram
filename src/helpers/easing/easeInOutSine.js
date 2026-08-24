// https://spicyyoghurt.com/tools/easing-functions
export default function easeInOutSine(t, b, c, d) {
    return t >= d ? b + c : easeInOutSineApply(t / d, c) + b;
}
export function easeInOutSineApply(v, c) {
    return -c / 2 * (Math.cos(Math.PI * v) - 1);
}
