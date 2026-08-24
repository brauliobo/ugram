var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import deferredPromise from '@helpers/cancellablePromise';
import StaticUtilityClass from '@lib/staticUtilityClass';
class EncryptionKeyStore extends StaticUtilityClass {
    static get() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.deferred)
                yield this.deferred;
            return this.key;
        });
    }
    static getAsBase64() {
        return __awaiter(this, void 0, void 0, function* () {
            const key = yield this.get();
            if (!key)
                return null;
            const exportedKey = yield crypto.subtle.exportKey('raw', key);
            const base64Key = btoa(String.fromCharCode(...new Uint8Array(exportedKey)));
            return base64Key;
        });
    }
    static save(key) {
        var _a;
        this.key = key || null;
        (_a = this.deferred) === null || _a === void 0 ? void 0 : _a.resolve();
        this.deferred = undefined;
    }
    /**
     * Mainly for Service Worker
     */
    static resetDeferred() {
        this.key = null;
        this.deferred = deferredPromise();
    }
}
EncryptionKeyStore.key = null;
EncryptionKeyStore.deferred = deferredPromise();
export default EncryptionKeyStore;
