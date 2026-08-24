export default function blurActiveElement() {
    var _a;
    if ((_a = document.activeElement) === null || _a === void 0 ? void 0 : _a.blur) {
        document.activeElement.blur();
        return true;
    }
    return false;
}
