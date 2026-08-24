function cacheCallback(callback) {
    const stringResults = {}, numberResults = {};
    return (value) => {
        var _a;
        var _b;
        const key = '_' + value;
        return (_a = (_b = (typeof (value) === 'string' ? stringResults : numberResults))[key]) !== null && _a !== void 0 ? _a : (_b[key] = callback(value));
    };
}
export default cacheCallback;
