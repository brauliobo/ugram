import deferredPromise from '@helpers/cancellablePromise';
let worker;
let promises;
export default function detectLanguage(text) {
    if (!worker) {
        worker = new Worker(new URL('./tinyld.worker.js', import.meta.url), { type: 'module' });
        worker.addEventListener('message', (e) => {
            const { lang } = e.data;
            const promise = promises.shift();
            promise.resolve(lang);
        });
        promises = [];
    }
    const deferred = deferredPromise();
    promises.push(deferred);
    worker.postMessage({ text });
    return deferred;
}
