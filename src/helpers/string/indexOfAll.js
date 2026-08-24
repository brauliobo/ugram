export default function indexOfAll(string, needle) {
    const regExp = new RegExp(needle, 'g');
    const indexes = [];
    let match;
    while (match = regExp.exec(string)) {
        indexes.push(match.index);
    }
    return indexes;
}
