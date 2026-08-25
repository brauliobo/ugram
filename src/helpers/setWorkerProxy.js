import { CURRENT_ACCOUNT_QUERY_PARAM } from '@lib/accounts/constants';
import { THREADED_WORKER_PROTOCOL_QUERY_PARAM } from '@lib/threadedWorkerTypes';
export function makeWorkerURL(url) {
    if (!(url instanceof URL)) {
        url = new URL(url + '', location.href);
    }
    if (location.search && url.protocol !== 'blob:') {
        const params = new URLSearchParams(location.search);
        params.forEach((value, key) => {
            if (key === CURRENT_ACCOUNT_QUERY_PARAM || key === THREADED_WORKER_PROTOCOL_QUERY_PARAM)
                return;
            url.searchParams.set(key, value);
        });
    }
    // exclude useless params
    url.searchParams.delete('swfix');
    return url;
}
export default function setWorkerProxy() {
    // * hook worker constructor to set search parameters (test, debug, etc)
    const workerHandler = {
        construct(target, args) {
            args[0] = makeWorkerURL(args[0]);
            return new target(...args);
        }
    };
    [
        typeof (Worker) !== 'undefined' && Worker,
        typeof (SharedWorker) !== 'undefined' && SharedWorker
    ].filter(Boolean).forEach((w) => {
        window[w.name] = new Proxy(w, workerHandler);
    });
}
setWorkerProxy();
