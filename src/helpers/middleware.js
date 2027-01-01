import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import makeError from '@helpers/makeError';
const createDetails = () => ({
    cleaned: false,
    inner: [],
    onCleanCallbacks: []
});
const MIDDLEWARE_ERROR = makeError('MIDDLEWARE');
export const isMiddlewareError = (err) => err?.type === MIDDLEWARE_ERROR.type;
export const ignoreMiddlewareError = (err) => {
    if(!isMiddlewareError(err)) {
        throw err;
    }
};
// * onClean == cancel promises, etc
// * onDestroy == destructor
export class MiddlewareHelper {
    constructor() {
        this.details = createDetails();
        this.onDestroyCallbacks = [];
        this.onDestroy = (callback) => {
            if (this.destroyed)
                return callback();
            this.onDestroyCallbacks.push(callback);
        };
    }
    clean() {
        const details = this.details;
        details.cleaned = true;
        details.inner.splice(0, details.inner.length).forEach((helper) => helper.destroy());
        details.onCleanCallbacks.splice(0, details.onCleanCallbacks.length).forEach((callback) => callback());
        details.middleware = undefined;
        this.details = createDetails();
    }
    destroy() {
        this.destroyed = true;
        this.clean();
        this.onDestroyCallbacks.splice(0, this.onDestroyCallbacks.length).forEach((callback) => callback());
        if (this.parent) {
            indexOfAndSplice(this.parent.details.inner, this);
            this.parent = undefined;
        }
    }
    createMiddlewareForDetails(details, additionalCallback) {
        const middleware = () => {
            return !details.cleaned && (!additionalCallback || additionalCallback());
        };
        middleware.create = () => {
            if (!middleware())
                throw MIDDLEWARE_ERROR;
            const helper = getMiddleware();
            helper.parent = this;
            details.inner.push(helper);
            return helper;
        };
        middleware.onClean = (callback) => {
            if (!middleware())
                return callback();
            details.onCleanCallbacks.push(callback);
        };
        middleware.onDestroy = this.onDestroy;
        return middleware;
    }
    get(additionalCallback) {
        var _a;
        const details = this.details;
        if (details.cleaned) {
            return this.createMiddlewareForDetails(details);
        }
        if (additionalCallback) {
            return this.createMiddlewareForDetails(details, additionalCallback);
        }
        return (_a = details.middleware) !== null && _a !== void 0 ? _a : (details.middleware = this.createMiddlewareForDetails(details));
    }
}
// * will change .cleaned and new instance will be created
export function getMiddleware() {
    return new MiddlewareHelper();
}
