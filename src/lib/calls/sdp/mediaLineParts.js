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
var _SDPMediaLineParts_type, _SDPMediaLineParts_port, _SDPMediaLineParts_protocol, _SDPMediaLineParts_ids;
class SDPMediaLineParts {
    constructor(type, port, protocol, ids) {
        _SDPMediaLineParts_type.set(this, void 0);
        _SDPMediaLineParts_port.set(this, void 0);
        _SDPMediaLineParts_protocol.set(this, void 0);
        _SDPMediaLineParts_ids.set(this, void 0);
        __classPrivateFieldSet(this, _SDPMediaLineParts_type, type, "f");
        __classPrivateFieldSet(this, _SDPMediaLineParts_port, port, "f");
        __classPrivateFieldSet(this, _SDPMediaLineParts_protocol, protocol, "f");
        __classPrivateFieldSet(this, _SDPMediaLineParts_ids, ids, "f");
    }
    get type() {
        return __classPrivateFieldGet(this, _SDPMediaLineParts_type, "f");
    }
    get port() {
        return __classPrivateFieldGet(this, _SDPMediaLineParts_port, "f");
    }
    get protocol() {
        return __classPrivateFieldGet(this, _SDPMediaLineParts_protocol, "f");
    }
    get ids() {
        return __classPrivateFieldGet(this, _SDPMediaLineParts_ids, "f");
    }
    toString() {
        return this.type + ' ' + this.port + ' ' + this.protocol + ' ' + this.ids.join(' ');
    }
}
_SDPMediaLineParts_type = new WeakMap(), _SDPMediaLineParts_port = new WeakMap(), _SDPMediaLineParts_protocol = new WeakMap(), _SDPMediaLineParts_ids = new WeakMap();
export default SDPMediaLineParts;
