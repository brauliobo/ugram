export default function defineNotNumerableProperties(obj, names) {
    // const perf = performance.now();
    const props = { writable: true, configurable: true };
    const out = {};
    names.forEach((name) => {
        if (!obj.hasOwnProperty(name)) {
            out[name] = props;
        }
    });
    Object.defineProperties(obj, out);
    // console.log('defineNotNumerableProperties time:', performance.now() - perf);
}
