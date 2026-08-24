export default function exceptKeys(obj, keys) {
    const set = new Set(keys);
    const res = {};
    Object.keys(obj).forEach((key) => {
        if (set.has(key))
            return;
        res[key] = obj[key];
    });
    return res;
}
