import deferredPromise from '@helpers/cancellablePromise';
import makeError from '@helpers/makeError';
import { logger } from '@lib/logger';
import { invokeVoidAll, log } from '@lib/serviceWorker/index.service';
const downloadMap = new Map();
const pendingFetchWaiters = new Map();
const DOWNLOAD_FETCH_WAIT_MS = 10_000;
const DOWNLOAD_ERROR = makeError('UNKNOWN');
const DOWNLOAD_TEST = false;
self.downloadMap = downloadMap;
function settlePendingFetch(id, item) {
    const waiter = pendingFetchWaiters.get(id);
    if (waiter) {
        pendingFetchWaiters.delete(id);
        waiter(item);
    }
}
function waitForDownloadItem(id) {
    const existing = downloadMap.get(id);
    if (existing) {
        return Promise.resolve(existing);
    }
    return new Promise((resolve) => {
        const timer = setTimeout(() => {
            if (pendingFetchWaiters.get(id) === finish) {
                pendingFetchWaiters.delete(id);
            }
            resolve(downloadMap.get(id));
        }, DOWNLOAD_FETCH_WAIT_MS);
        const finish = (item) => {
            clearTimeout(timer);
            resolve(item);
        };
        pendingFetchWaiters.set(id, finish);
    });
}
const events = {
    download: (payload) => {
        const { id } = payload;
        if (downloadMap.has(id)) {
            return Promise.reject(DOWNLOAD_ERROR);
        }
        const log = logger('DOWNLOAD-' + id);
        log('prepare');
        // const y = (20 * 1024 * 1024) / payload.limitPart;
        // const strategy = new ByteLengthQueuingStrategy({highWaterMark: y});
        // let controller: TransformStreamDefaultController<DownloadType>;
        const strategy = new CountQueuingStrategy({ highWaterMark: 1 });
        // const transformStream = new TransformStream<DownloadType, DownloadType>(/* {
        //   start: (_controller) => controller = _controller,
        // },  */undefined, strategy, strategy);
        // const {readable, writable} = transformStream;
        // const writer = writable.getWriter();
        const promise = deferredPromise();
        promise.then(() => {
            setTimeout(() => {
                downloadMap.delete(id);
            }, 5e3);
        }, () => {
            downloadMap.delete(id);
        });
        // writer.closed.then(promise.resolve, promise.reject);
        let controller;
        const readable = new ReadableStream({
            start: (_controller) => {
                controller = _controller;
            },
            cancel: (reason) => {
                log('cancel', id, reason);
                promise.reject(DOWNLOAD_ERROR);
            }
        }, strategy);
        // writer.closed.catch(noop).finally(() => {
        //   log.error('closed writer');
        //   onEnd();
        // });
        // const downloadPromise = writer.closed.catch(() => {throw DOWNLOAD_ERROR;});
        const item = Object.assign(Object.assign({}, payload), { 
            // transformStream,
            readableStream: readable, 
            // writableStream: writable,
            // writer,
            // downloadPromise,
            promise,
            controller,
            log });
        downloadMap.set(id, item);
        settlePendingFetch(id, item);
        // return downloadPromise;
        return promise.catch(() => { throw DOWNLOAD_ERROR; });
    },
    downloadChunk: ({ id, chunk }) => {
        const item = downloadMap.get(id);
        if (!item) {
            return Promise.reject();
        }
        // log('got chunk', id, chunk.length);
        // return item.controller.enqueue(chunk);
        // return item.writer.write(chunk);
        // @ts-ignore
        return item.controller.enqueue(chunk);
    },
    downloadFinalize: (id) => {
        const item = downloadMap.get(id);
        if (!item) {
            return Promise.reject();
        }
        item.log('finalize');
        item.promise.resolve();
        // return item.controller.terminate();
        // return item.writer.close();
        return item.controller.close();
    },
    downloadCancel: (id) => {
        settlePendingFetch(id, undefined);
        const item = downloadMap.get(id);
        if (!item) {
            return;
        }
        item.log('cancel');
        item.promise.reject();
        // return item.controller.error();
        // return item.writer.abort();
        return item.controller.error();
    }
};
export default function handleDownload(serviceMessagePort) {
    serviceMessagePort.addMultipleEventsListeners(events);
    return {
        onDownloadFetch,
        onClosedWindows: cancelAllDownloads
    };
}
function onDownloadFetch(event, params) {
    invokeVoidAll('downloadRequestReceived', params);
    const promise = waitForDownloadItem(params).then((item) => {
        if (!item || (item.used && !DOWNLOAD_TEST)) {
            log.warn('no such download', params);
            return;
        }
        item.log('fetch');
        item.used = true;
        const stream = item.readableStream;
        const response = new Response(stream, { headers: item.headers, status: 200 });
        return response;
    });
    event.respondWith(promise);
}
function cancelAllDownloads() {
    log('cancelling all downloads');
    if (downloadMap.size) {
        for (const [id, item] of downloadMap) {
            // item.writer.abort().catch(noop);
            item.controller.error();
        }
    }
}
