import ctx from '@environment/ctx';
const cache = new Map();
Function.prototype.cache = function (thisArg, ...args) {
    let cached = cache.get(this);
    if (cached) {
        return cached.result;
    }
    const result = this.apply(thisArg, args);
    cache.set(this, cached = {
        result,
        timeout: ctx.setTimeout(() => {
            cache.delete(this);
        }, 60000)
    });
    return result;
};
