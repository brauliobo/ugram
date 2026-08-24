import IS_SHARED_WORKER_OFFSCREEN_CANVAS_SUPPORTED from '@environment/sharedWorkerOffscreenCanvasSupport';
import { logger } from '@lib/logger';
/**
 * The spoiler-rendering worker. It presents into OffscreenCanvases transferred from
 * the tab, which is incompatible with a SharedWorker (see
 * IS_SHARED_WORKER_OFFSCREEN_CANVAS_SUPPORTED — a cross-process present kills the
 * renderer), so it runs as a per-tab dedicated Worker. The SharedWorker branch is
 * kept behind that flag in case the platform ever supports the combination.
 *
 * Consumers (bluff spoilers, media spoilers) hold a refcounted handle that owns
 * their message listener; the underlying connection and the per-tab 'bye' are
 * managed here only.
 */
const log = logger('spoiler-renderer');
const messageListeners = new Set();
let connection;
let users = 0;
let failed = false;
let pagehideListenerAdded = false;
export function hasSpoilerRendererFailed() {
    return failed;
}
function onError(error) {
    log.error('the worker failed, new spoilers will fall back to the main thread', error);
    failed = true;
    messageListeners.forEach((listener) => listener({ type: 'connection-error' }));
}
function connect() {
    let port, dispose;
    if (IS_SHARED_WORKER_OFFSCREEN_CANVAS_SUPPORTED) {
        const sharedWorker = new SharedWorker(new URL('./spoilerRenderer.worker.js', import.meta.url), { type: 'module' });
        sharedWorker.addEventListener('error', onError);
        port = sharedWorker.port;
        dispose = () => {
            port.postMessage({ type: 'bye' });
            port.close();
        };
        // tell the worker to drop this tab's state when the tab goes away
        if (!pagehideListenerAdded) {
            pagehideListenerAdded = true;
            window.addEventListener('pagehide', () => {
                connection === null || connection === void 0 ? void 0 : connection.port.postMessage({ type: 'bye' });
            });
        }
    }
    else {
        const worker = new Worker(new URL('./spoilerRenderer.worker.js', import.meta.url), { type: 'module' });
        worker.addEventListener('error', onError);
        port = worker;
        dispose = () => worker.terminate();
    }
    port.onmessage = (event) => {
        messageListeners.forEach((listener) => listener(event.data));
    };
    return { port, dispose };
}
export function retainSpoilerRenderer(onMessage) {
    ++users;
    connection !== null && connection !== void 0 ? connection : (connection = connect());
    if (onMessage)
        messageListeners.add(onMessage);
    let released = false;
    return {
        postMessage: (message, transfer) => {
            if (!released)
                connection === null || connection === void 0 ? void 0 : connection.port.postMessage(message, transfer);
        },
        release: () => {
            if (released)
                return;
            released = true;
            if (onMessage)
                messageListeners.delete(onMessage);
            if (!--users && connection) {
                connection.dispose();
                connection = undefined;
            }
        }
    };
}
