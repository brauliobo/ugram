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
var _CTR_counter, _CTR_remainingCounter, _CTR_remainingCounterIndex, _CTR_aes, _CTR_cryptoKey;
import AES from '@cryptography/aes';
import bytesFromWordss from '@helpers/bytes/bytesFromWordss';
export class Counter {
    constructor(initialValue) {
        this.counter = initialValue;
    }
    increment() {
        const counter = this.counter;
        for (let i = 15; i >= 0; --i) {
            if (counter[i] === 255) {
                counter[i] = 0;
            }
            else {
                ++counter[i];
                break;
            }
        }
    }
}
class CTR {
    constructor(key, counter, cryptoKey) {
        _CTR_counter.set(this, void 0);
        _CTR_remainingCounter.set(this, void 0);
        _CTR_remainingCounterIndex.set(this, void 0);
        _CTR_aes.set(this, void 0);
        _CTR_cryptoKey.set(this, void 0);
        __classPrivateFieldSet(this, _CTR_counter, new Counter(counter), "f");
        __classPrivateFieldSet(this, _CTR_aes, new AES(key), "f");
        __classPrivateFieldSet(this, _CTR_remainingCounterIndex, 16, "f");
        __classPrivateFieldSet(this, _CTR_cryptoKey, cryptoKey, "f");
    }
    get counter() {
        return __classPrivateFieldGet(this, _CTR_counter, "f");
    }
    update(payload) {
        var _a, _b;
        const encrypted = payload.slice();
        for (let i = 0; i < encrypted.length; ++i) {
            if (__classPrivateFieldGet(this, _CTR_remainingCounterIndex, "f") === 16) {
                __classPrivateFieldSet(this, _CTR_remainingCounter, new Uint8Array(bytesFromWordss(__classPrivateFieldGet(this, _CTR_aes, "f").encrypt(__classPrivateFieldGet(this, _CTR_counter, "f").counter))), "f");
                __classPrivateFieldSet(this, _CTR_remainingCounterIndex, 0, "f");
                __classPrivateFieldGet(this, _CTR_counter, "f").increment();
            }
            encrypted[i] ^= __classPrivateFieldGet(this, _CTR_remainingCounter, "f")[__classPrivateFieldSet(this, _CTR_remainingCounterIndex, (_b = __classPrivateFieldGet(this, _CTR_remainingCounterIndex, "f"), _a = _b++, _b), "f"), _a];
        }
        return encrypted;
    }
}
_CTR_counter = new WeakMap(), _CTR_remainingCounter = new WeakMap(), _CTR_remainingCounterIndex = new WeakMap(), _CTR_aes = new WeakMap(), _CTR_cryptoKey = new WeakMap();
export default CTR;
