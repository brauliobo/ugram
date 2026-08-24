export default function maybe2x(str) {
    return str + (window.devicePixelRatio > 1 ? '@2x' : '');
}
