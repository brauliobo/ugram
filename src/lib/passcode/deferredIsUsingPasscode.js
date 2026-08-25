import deferredPromise from '@helpers/cancellablePromise';
import StaticUtilityClass from '@lib/staticUtilityClass';
class DeferredIsUsingPasscode extends StaticUtilityClass {
    static resolveDeferred(value) {
        var _a;
        this.value = value;
        (_a = this.deferred) === null || _a === void 0 ? void 0 : _a.resolve();
        this.deferred = undefined;
    }
    static async isUsingPasscode() {
        if (this.deferred)
            await this.deferred;
        if (typeof this.value !== 'boolean')
            throw new Error('Is using passcode is not boolean WTF?');
        return this.value;
    }
    static isUsingPasscodeUndeferred() {
        return this.value;
    }
    /**
     * Mainly for Service worker
     */
    static resetDeferred() {
        this.value = undefined;
        this.deferred = deferredPromise();
    }
}
DeferredIsUsingPasscode.deferred = deferredPromise();
export default DeferredIsUsingPasscode;
