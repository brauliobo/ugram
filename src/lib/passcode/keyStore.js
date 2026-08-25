import deferredPromise from '@helpers/cancellablePromise';
import StaticUtilityClass from '@lib/staticUtilityClass';
class EncryptionKeyStore extends StaticUtilityClass {
    static async get() {
        if (this.deferred)
            await this.deferred;
        return this.key;
    }
    static async getAsBase64() {
        const key = await this.get();
        if (!key)
            return null;
        const exportedKey = await crypto.subtle.exportKey('raw', key);
        const base64Key = btoa(String.fromCharCode(...new Uint8Array(exportedKey)));
        return base64Key;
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
