export default function indexOfAndSplice(array, item) {
    const idx = array.indexOf(item);
    const spliced = idx === -1 ? undefined : array.splice(idx, 1);
    return spliced === null || spliced === void 0 ? void 0 : spliced[0];
}
