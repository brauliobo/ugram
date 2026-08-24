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
var _SDPMediaSection_lines, _SDPMediaSection_mediaLine, _SDPMediaSection_attributes, _SDPMediaSection_direction;
import SDPAttributes from '@lib/calls/sdp/attributes';
class SDPMediaSection {
    constructor(lines) {
        _SDPMediaSection_lines.set(this, void 0);
        _SDPMediaSection_mediaLine.set(this, void 0);
        _SDPMediaSection_attributes.set(this, void 0);
        _SDPMediaSection_direction.set(this, void 0);
        __classPrivateFieldSet(this, _SDPMediaSection_lines, lines, "f");
        __classPrivateFieldSet(this, _SDPMediaSection_mediaLine, lines[0], "f");
        __classPrivateFieldSet(this, _SDPMediaSection_attributes, __classPrivateFieldSet(this, _SDPMediaSection_direction, null, "f"), "f");
    }
    get lines() {
        return __classPrivateFieldGet(this, _SDPMediaSection_lines, "f");
    }
    get mediaLine() {
        return __classPrivateFieldGet(this, _SDPMediaSection_mediaLine, "f");
    }
    get mediaLineParts() {
        return __classPrivateFieldGet(this, _SDPMediaSection_mediaLine, "f").mediaLineParts;
    }
    get mediaType() {
        return this.mediaLineParts.type;
    }
    get direction() {
        if (!__classPrivateFieldGet(this, _SDPMediaSection_direction, "f")) {
            const attributes = this.attributes;
            let direction;
            if (attributes.get('sendonly').exists)
                direction = 'sendonly';
            else if (attributes.get('recvonly').exists)
                direction = 'recvonly';
            else if (attributes.get('inactive').exists)
                direction = 'inactive';
            else
                direction = 'sendrecv';
            __classPrivateFieldSet(this, _SDPMediaSection_direction, direction, "f");
        }
        return __classPrivateFieldGet(this, _SDPMediaSection_direction, "f");
    }
    get isSending() {
        return this.direction === 'sendrecv' || this.direction === 'sendonly';
    }
    get isReceiving() {
        return this.direction === 'sendrecv' || this.direction === 'recvonly';
    }
    get attributes() {
        __classPrivateFieldGet(this, _SDPMediaSection_attributes, "f") || (__classPrivateFieldSet(this, _SDPMediaSection_attributes, new SDPAttributes(this.lines), "f"));
        return __classPrivateFieldGet(this, _SDPMediaSection_attributes, "f");
    }
    get mid() {
        return this.attributes.get('mid').value;
    }
    lookupAttributeKeys(keys) {
        const out = {};
        for (const key in keys) {
            const result = this.attributes.get(key);
            // @ts-ignore
            const resultShouldBeArray = !keys[key];
            if (!result) {
                out[key] = resultShouldBeArray ? [] : undefined;
            }
            else {
                out[key] = resultShouldBeArray ? result.lines : result.value;
            }
        }
        return out;
    }
}
_SDPMediaSection_lines = new WeakMap(), _SDPMediaSection_mediaLine = new WeakMap(), _SDPMediaSection_attributes = new WeakMap(), _SDPMediaSection_direction = new WeakMap();
export default SDPMediaSection;
