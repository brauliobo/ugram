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
var _SDPAttributeSplitted_key, _SDPAttributeSplitted_value;
class SDPAttributeSplitted {
    // key = 'ssrc-group', value = 'SIM 1 2 3'
    constructor(key, value) {
        _SDPAttributeSplitted_key.set(this, void 0);
        _SDPAttributeSplitted_value.set(this, void 0);
        __classPrivateFieldSet(this, _SDPAttributeSplitted_key, key, "f");
        __classPrivateFieldSet(this, _SDPAttributeSplitted_value, value, "f");
    }
    get key() {
        return __classPrivateFieldGet(this, _SDPAttributeSplitted_key, "f");
    }
    get value() {
        return __classPrivateFieldGet(this, _SDPAttributeSplitted_value, "f");
    }
}
_SDPAttributeSplitted_key = new WeakMap(), _SDPAttributeSplitted_value = new WeakMap();
export default SDPAttributeSplitted;
