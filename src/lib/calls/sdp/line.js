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
var _SDPLine_key, _SDPLine_value, _SDPLine_mediaLineParts, _SDPLine_parsed;
import splitStringByLimitWithRest from '@helpers/string/splitStringByLimitWithRest';
import SDPAttributeSplitted from '@lib/calls/sdp/attributeSplitted';
import SDPMediaLineParts from '@lib/calls/sdp/mediaLineParts';
class SDPLine {
    // key = 'a', value = 'ssrc-group:SIM 1 2 3'
    constructor(key, value) {
        _SDPLine_key.set(this, void 0);
        _SDPLine_value.set(this, void 0);
        _SDPLine_mediaLineParts.set(this, void 0);
        _SDPLine_parsed.set(this, void 0);
        __classPrivateFieldSet(this, _SDPLine_key, key, "f");
        if (typeof (value) === 'string') {
            __classPrivateFieldSet(this, _SDPLine_value, value, "f");
            if (key === 'm') {
                const splitted = value.split(' ');
                __classPrivateFieldSet(this, _SDPLine_mediaLineParts, new SDPMediaLineParts(splitted[0], splitted[1], splitted[2], splitted.slice(3)), "f");
            }
            else {
                if (key === 'a') {
                    const result = splitStringByLimitWithRest(value, ':', 1);
                    value = result[0];
                    __classPrivateFieldSet(this, _SDPLine_parsed, result.length === 1 ? new SDPAttributeSplitted(value, null) : new SDPAttributeSplitted(value, result[1]), "f");
                }
            }
        }
        else {
            if (value instanceof SDPMediaLineParts) {
                __classPrivateFieldSet(this, _SDPLine_mediaLineParts, value, "f");
                __classPrivateFieldSet(this, _SDPLine_value, value.toString(), "f");
            }
            else if (value instanceof SDPAttributeSplitted) {
                __classPrivateFieldSet(this, _SDPLine_parsed, value, "f");
                __classPrivateFieldSet(this, _SDPLine_value, value.value ? `${value.key}:${value.value}` : value.key, "f");
            }
        }
    }
    get key() {
        return __classPrivateFieldGet(this, _SDPLine_key, "f");
    }
    get value() {
        return __classPrivateFieldGet(this, _SDPLine_value, "f");
    }
    get parsed() {
        return __classPrivateFieldGet(this, _SDPLine_parsed, "f");
    }
    get mediaLineParts() {
        return __classPrivateFieldGet(this, _SDPLine_mediaLineParts, "f");
    }
    toString() {
        return `${this.key}=${this.value}`;
    }
}
_SDPLine_key = new WeakMap(), _SDPLine_value = new WeakMap(), _SDPLine_mediaLineParts = new WeakMap(), _SDPLine_parsed = new WeakMap();
export default SDPLine;
