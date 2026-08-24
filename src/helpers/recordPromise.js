import dT from '@helpers/dT';
export function recordPromise(promise, description, log = console) {
    if (!(promise instanceof Promise)) {
        return promise;
    }
    const perf = performance.now();
    log.warn(dT(), 'start', description);
    promise.then(() => {
        log.warn(dT(), 'end', description, performance.now() - perf);
    });
    const timeout = setTimeout(() => {
        log.warn(dT(), 'timeout', description, performance.now() - perf);
    }, 1e3);
    promise.finally(() => {
        clearTimeout(timeout);
    });
    return promise;
}
export function recordPromiseBound(log) {
    return (...args) => {
        return recordPromise(...args, log);
    };
}
