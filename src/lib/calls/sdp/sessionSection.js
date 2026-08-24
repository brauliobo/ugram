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
var _SDPSessionSection_lines, _SDPSessionSection_sessionId;
class SDPSessionSection {
    constructor(lines) {
        _SDPSessionSection_lines.set(this, void 0);
        _SDPSessionSection_sessionId.set(this, void 0);
        __classPrivateFieldSet(this, _SDPSessionSection_lines, lines, "f");
        __classPrivateFieldSet(this, _SDPSessionSection_sessionId, lines.filter((line) => line.key === 'o').map((line) => line.value.split(' ')[1])[0], "f");
    }
    get lines() {
        return __classPrivateFieldGet(this, _SDPSessionSection_lines, "f");
    }
    get sessionId() {
        return __classPrivateFieldGet(this, _SDPSessionSection_sessionId, "f");
    }
}
_SDPSessionSection_lines = new WeakMap(), _SDPSessionSection_sessionId = new WeakMap();
export default SDPSessionSection;
