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
var _SDPAttributeInner_key, _SDPAttributeInner_lines, _SDPAttributeInner_prefix, _SDPAttributeInner_nestedMap, _SDPAttributeInner_missed, _SDPAttributeInner_keys;
import splitStringByLimitWithRest from '@helpers/string/splitStringByLimitWithRest';
class SDPAttributeInner {
    constructor(key, lines, prefix = ':', missed = false) {
        _SDPAttributeInner_key.set(this, void 0);
        _SDPAttributeInner_lines.set(this, void 0);
        _SDPAttributeInner_prefix.set(this, void 0);
        _SDPAttributeInner_nestedMap.set(this, void 0);
        _SDPAttributeInner_missed.set(this, void 0);
        _SDPAttributeInner_keys.set(this, void 0);
        __classPrivateFieldSet(this, _SDPAttributeInner_key, key, "f");
        __classPrivateFieldSet(this, _SDPAttributeInner_lines, lines, "f");
        __classPrivateFieldSet(this, _SDPAttributeInner_prefix, prefix, "f");
        __classPrivateFieldSet(this, _SDPAttributeInner_missed, missed, "f");
        __classPrivateFieldSet(this, _SDPAttributeInner_nestedMap, missed ? new Map() : null, "f");
        __classPrivateFieldSet(this, _SDPAttributeInner_keys, missed ? [] : null, "f");
    }
    get lines() {
        return __classPrivateFieldGet(this, _SDPAttributeInner_lines, "f");
    }
    get value() {
        return __classPrivateFieldGet(this, _SDPAttributeInner_missed, "f") || !this.lines.length ? null : this.lines[0];
    }
    get exists() {
        return !__classPrivateFieldGet(this, _SDPAttributeInner_missed, "f");
    }
    get key() {
        return __classPrivateFieldGet(this, _SDPAttributeInner_key, "f");
    }
    get keys() {
        SDPAttributeInner.fill(this);
        return __classPrivateFieldGet(this, _SDPAttributeInner_keys, "f");
    }
    forEach(callback) {
        SDPAttributeInner.fill(this);
        __classPrivateFieldGet(this, _SDPAttributeInner_nestedMap, "f").forEach(callback);
    }
    get(key) {
        SDPAttributeInner.fill(this);
        return __classPrivateFieldGet(this, _SDPAttributeInner_nestedMap, "f").get(key) || new SDPAttributeInner(key, [], ':', true);
    }
    static fill(attribute) {
        if (__classPrivateFieldGet(attribute, _SDPAttributeInner_nestedMap, "f") !== null) {
            return;
        }
        const map = new Map();
        attribute.lines.forEach((str) => {
            const [key, rest] = splitStringByLimitWithRest(str, __classPrivateFieldGet(attribute, _SDPAttributeInner_prefix, "f"), 1);
            const values = map.get(key) || [];
            map.set(key, [...values, rest || '']);
        });
        const nestedMap = __classPrivateFieldSet(attribute, _SDPAttributeInner_nestedMap, SDPAttributeInner.makeAttributes(map), "f");
        __classPrivateFieldSet(attribute, _SDPAttributeInner_keys, Array.from(nestedMap.keys()), "f");
    }
    static makeAttributes(innerParts) {
        const out = new Map();
        innerParts.forEach((lines, key) => {
            out.set(key, new SDPAttributeInner(key, lines));
        });
        return out;
    }
}
_SDPAttributeInner_key = new WeakMap(), _SDPAttributeInner_lines = new WeakMap(), _SDPAttributeInner_prefix = new WeakMap(), _SDPAttributeInner_nestedMap = new WeakMap(), _SDPAttributeInner_missed = new WeakMap(), _SDPAttributeInner_keys = new WeakMap();
export default SDPAttributeInner;
