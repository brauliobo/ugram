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
var _SDPAttributes_lines, _SDPAttributes_attributes;
import SDPAttributeInner from '@lib/calls/sdp/attributeInner';
class SDPAttributes {
    constructor(lines) {
        _SDPAttributes_lines.set(this, void 0);
        _SDPAttributes_attributes.set(this, void 0);
        __classPrivateFieldSet(this, _SDPAttributes_lines, lines, "f");
        __classPrivateFieldSet(this, _SDPAttributes_attributes, new Map(), "f");
        SDPAttributes.fillAttributes(this);
    }
    get(key) {
        return __classPrivateFieldGet(this, _SDPAttributes_attributes, "f").get(key) || new SDPAttributeInner(key, [], ' ', true);
    }
    static fillAttributes(attributes) {
        const attributesMap = new Map();
        __classPrivateFieldGet(attributes, _SDPAttributes_lines, "f").forEach((line) => {
            if (line.key === 'a') {
                const { key, value } = line.parsed;
                let linesArray = attributesMap.get(key);
                if (!linesArray) {
                    linesArray = [];
                    attributesMap.set(key, linesArray);
                }
                linesArray.push(value || '');
            }
        });
        attributesMap.forEach((linesArray, key) => {
            __classPrivateFieldGet(attributes, _SDPAttributes_attributes, "f").set(key, new SDPAttributeInner(key, linesArray, ' ', false));
        });
    }
}
_SDPAttributes_lines = new WeakMap(), _SDPAttributes_attributes = new WeakMap();
export default SDPAttributes;
