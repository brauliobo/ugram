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
class DeferredIsUsingPasscode extends StaticUtilityClass {
    static resolveDeferred(value) {
        var _a;
        this.value = value;
        (_a = this.deferred) === null || _a === void 0 ? void 0 : _a.resolve();
        this.deferred = undefined;
    }
    static isUsingPasscode() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.deferred)
                yield this.deferred;
            if (typeof this.value !== 'boolean')
                throw new Error('Is using passcode is not boolean WTF?');
            return this.value;
        });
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
