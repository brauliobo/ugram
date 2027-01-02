export default function blurActiveElement() {
    const activeElement = document.activeElement;
    if(
        activeElement &&
        activeElement !== document.body &&
        activeElement !== document.documentElement &&
        activeElement.blur
    ) {
        activeElement.blur();
        return true;
    }
    return false;
}
