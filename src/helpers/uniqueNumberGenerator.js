var __classPrivateFieldSet = (this && this.__classPrivateFieldSet) || function (receiver, state, value, kind, f) {
    if (kind === "m") throw new TypeError("Private method is not writable");
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a setter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
    return (kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value)), value;
};
var __classPrivateFieldGet = (this && this.__classPrivateFieldGet) || function (receiver, state, kind, f) {
    if (kind === "a" && !f) throw new TypeError("Private accessor was defined without a getter");
    if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
    return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
};
var _UniqueNumberGenerator_set, _UniqueNumberGenerator_min, _UniqueNumberGenerator_max;
class UniqueNumberGenerator {
    constructor(min, max) {
        _UniqueNumberGenerator_set.set(this, void 0);
        _UniqueNumberGenerator_min.set(this, void 0);
        _UniqueNumberGenerator_max.set(this, void 0);
        __classPrivateFieldSet(this, _UniqueNumberGenerator_set, new Set(), "f");
        __classPrivateFieldSet(this, _UniqueNumberGenerator_min, min, "f");
        __classPrivateFieldSet(this, _UniqueNumberGenerator_max, max, "f");
    }
    generate() {
        const min = __classPrivateFieldGet(this, _UniqueNumberGenerator_min, "f");
        const max = __classPrivateFieldGet(this, _UniqueNumberGenerator_max, "f");
        const set = __classPrivateFieldGet(this, _UniqueNumberGenerator_set, "f");
        const maxTries = max - min + 1;
        let value = Math.floor(min + maxTries * Math.random()), _try = 0;
        while (set.has(value)) {
            if (value < max) {
                ++value;
            }
            else {
                value = min;
            }
            if (++_try >= maxTries) {
                return null;
            }
        }
        set.add(value);
        return value;
    }
    add(value) {
        __classPrivateFieldGet(this, _UniqueNumberGenerator_set, "f").add(value);
    }
}
_UniqueNumberGenerator_set = new WeakMap(), _UniqueNumberGenerator_min = new WeakMap(), _UniqueNumberGenerator_max = new WeakMap();
export default UniqueNumberGenerator;
