import noop from '@helpers/noop';
// в SW может быть сразу две переменных TRUE
export const IS_SERVICE_WORKER = typeof ServiceWorkerGlobalScope !== 'undefined' && self instanceof ServiceWorkerGlobalScope;
export const IS_WEB_WORKER = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope && !IS_SERVICE_WORKER;
export const IS_WORKER = IS_WEB_WORKER || IS_SERVICE_WORKER;
export const getWindowClients = () => {
    return self
        .clients
        .matchAll({ includeUncontrolled: false, type: 'window' });
};
export const getLastWindowClient = () => getWindowClients().then((windowClients) => windowClients.slice(-1)[0]);
const postMessage = (listener, ...args) => {
    try {
        // @ts-ignore
        listener.postMessage(...args);
    }
    catch (err) {
        console.error('[worker] postMessage error:', err, args);
    }
};
const notifyServiceWorker = (all, ...args) => {
    getWindowClients().then((listeners) => {
        if (!listeners.length) {
            // console.trace('no listeners?', self, listeners);
            return;
        }
        listeners.slice(all ? 0 : -1).forEach((listener) => {
            postMessage(listener, ...args);
        });
    });
};
const notifyWorker = (...args) => {
    postMessage(self, ...args);
};
export const notifySomeone = IS_SERVICE_WORKER ? notifyServiceWorker.bind(null, false) : (IS_WEB_WORKER ? notifyWorker : noop);
export const notifyAll = IS_SERVICE_WORKER ? notifyServiceWorker.bind(null, true) : (IS_WEB_WORKER ? notifyWorker : noop);
