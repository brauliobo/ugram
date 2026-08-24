/**
 * ignores `undefined` properties
 * `ignoreKeys` applies only at the top level — it is NOT propagated into nested objects
 */
export default function deepEqual(x, y, ignoreKeys) {
    const ignoreSet = ignoreKeys && new Set(ignoreKeys);
    const okok = (obj) => Object.keys(obj).filter((key) => obj[key] !== undefined);
    const ok = ignoreKeys ? (obj) => okok(obj).filter((key) => !ignoreSet.has(key)) : okok, tx = typeof x, ty = typeof y;
    return x && y && tx === 'object' && tx === ty ? (ok(x).length === ok(y).length &&
        ok(x).every((key) => deepEqual(x[key], y[key]))) : (x === y);
}
