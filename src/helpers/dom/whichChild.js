export default function whichChild(elem, countNonElements) {
    if (!(elem === null || elem === void 0 ? void 0 : elem.parentNode)) {
        return -1;
    }
    if (countNonElements) {
        return Array.from(elem.parentNode.childNodes).indexOf(elem);
    }
    let i = 0;
    // @ts-ignore
    while ((elem = elem.previousElementSibling) !== null)
        ++i;
    return i;
}
