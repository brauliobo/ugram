import noop from '@helpers/noop';
const deferredHelper = {
    isFulfilled: false,
    isRejected: false,
    notify: () => { },
    notifyAll: function (...args) {
        var _a;
        this.lastNotify = args;
        (_a = this.listeners) === null || _a === void 0 ? void 0 : _a.forEach((callback) => callback(...args));
    },
    addNotifyListener: function (callback) {
        var _a;
        if (this.lastNotify) {
            callback(...this.lastNotify);
        }
        ((_a = this.listeners) !== null && _a !== void 0 ? _a : (this.listeners = [])).push(callback);
    },
    resolve: function (value) {
        if (this.isFulfilled || this.isRejected)
            return;
        this.isFulfilled = true;
        this._resolve(value);
        this.onFinish();
    },
    reject: function (...args) {
        if (this.isRejected || this.isFulfilled)
            return;
        this.isRejected = true;
        this._reject(...args);
        this.onFinish();
    },
    onFinish: function () {
        this.notify = this.notifyAll = this.lastNotify = null;
        if (this.listeners)
            this.listeners.length = 0;
        if (this.cancel) {
            this.cancel = noop;
        }
    }
};
export default function deferredPromise() {
    let resolve, reject;
    const deferred = new Promise((_resolve, _reject) => {
        resolve = _resolve, reject = _reject;
    });
    Object.assign(deferred, deferredHelper);
    deferred._resolve = resolve;
    deferred._reject = reject;
    return deferred;
}
export function bindPromiseToDeferred(promise, deferred) {
    promise.then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred));
}
self.deferredPromise = deferredPromise;
