export default function splitStringByLimitWithRest(str, separator, limit) {
    const splitted = str.split(separator);
    const out = [];
    while (limit > 0 && splitted.length) {
        out.push(splitted.shift());
        --limit;
    }
    if (splitted.length) {
        out.push(splitted.join(separator));
    }
    return out;
}
