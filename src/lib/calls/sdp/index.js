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
var _SDP_session, _SDP_media;
class SDP {
    constructor(session, mediaSections) {
        _SDP_session.set(this, void 0);
        _SDP_media.set(this, void 0);
        __classPrivateFieldSet(this, _SDP_session, session, "f");
        __classPrivateFieldSet(this, _SDP_media, mediaSections, "f");
    }
    get session() {
        return __classPrivateFieldGet(this, _SDP_session, "f");
    }
    get media() {
        return __classPrivateFieldGet(this, _SDP_media, "f");
    }
    get bundle() {
        const bundleLine = this.session.lines.find((line) => { var _a; return ((_a = line.parsed) === null || _a === void 0 ? void 0 : _a.key) === 'group'; });
        return bundleLine.value.split(' ').slice(1);
    }
    toString() {
        return this.session.lines
            .concat(...this.media.map((section) => section.lines))
            .map((line) => line.toString()).join('\r\n') + '\r\n';
    }
}
_SDP_session = new WeakMap(), _SDP_media = new WeakMap();
export default SDP;
