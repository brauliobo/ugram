import deferredPromise from '@helpers/cancellablePromise';
export default function makeAction(promise) {
    const deferred = deferredPromise();
    promise.then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred));
    deferred.finally(() => {
        clearTimeout(timeout);
    });
    const timeout = setTimeout(() => {
        console.log('timeout');
    }, 0);
    return deferred;
}
