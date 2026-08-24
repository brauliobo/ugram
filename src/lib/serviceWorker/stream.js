var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import readBlobAsUint8Array from '@helpers/blob/readBlobAsUint8Array';
import bufferConcats from '@helpers/bytes/bufferConcats';
import deferredPromise from '@helpers/cancellablePromise';
import tryPatchMp4 from '@helpers/fixChromiumMp4';
import debounce from '@helpers/schedulers/debounce';
import pause from '@helpers/schedulers/pause';
import { getCurrentAccountFromURL } from '@lib/accounts/getCurrentAccountFromURL';
import CacheStorageController from '@lib/files/cacheStorage';
import { getMtprotoMessagePort, log, serviceMessagePort } from '@lib/serviceWorker/index.service';
import timeout from '@lib/serviceWorker/timeout';
const ctx = self;
const deferredPromises = new Map();
const cacheStorage = new CacheStorageController('cachedStreamChunks');
const USE_CACHE = true;
const TEST_SLOW = false;
const PRELOAD_SIZE = 20 * 1024 * 1024;
setInterval(() => {
    const mtprotoMessagePort = getMtprotoMessagePort();
    for (const [messagePort, promises] of deferredPromises) {
        if (messagePort === mtprotoMessagePort) {
            continue;
        }
        for (const taskId in promises) {
            const promise = promises[taskId];
            promise.reject();
        }
        deferredPromises.delete(messagePort);
    }
}, 120e3);
// The mime type is read out of the request URL, so it is fully attacker-controlled:
// echoing it back would let file bytes be served as markup from the app origin, where
// script can read the auth keys. This endpoint only ever serves streamable media
// (getDocumentURL picks it for doc.supportsStreaming), so anything else is handed to
// the browser as an opaque download instead.
const STREAMABLE_MIME_TYPE = /^(?:video|audio|image)\/[\w.+-]+$/;
function safeContentType(mimeType) {
    return STREAMABLE_MIME_TYPE.test(mimeType) ? mimeType : 'application/octet-stream';
}
const streams = new Map();
ctx.streams = streams;
class Stream {
    constructor(info) {
        this.info = info;
        this.loadedOffsets = new Set();
        this.destroy = () => {
            if (this.inUse > 0) { // still attached to a <video>; re-arm and re-check later instead of killing a live stream
                this.destroyDebounced();
                return;
            }
            this.destroyDebounced.clearTimeout();
            streams.delete(this.id);
            serviceMessagePort.invokeVoid('cancelFilePartRequests', {
                docId: Stream.getDocId(this.info),
                accountNumber: this.info.accountNumber
            }, getMtprotoMessagePort());
        };
        this.toggleInUse = (inUse) => {
            this.inUse = Math.max(0, this.inUse + (inUse ? 1 : -1));
            if (!this.inUse) {
                this.destroy();
            }
        };
        this.id = Stream.getId(info);
        streams.set(this.id, this);
        this.inUse = 0;
        // ! если грузить очень большое видео чанками по 512Кб в мобильном Safari, то стрим не запустится
        this.limitPart = info.size > (75 * 1024 * 1024) ? STREAM_CHUNK_UPPER_LIMIT : STREAM_CHUNK_MIDDLE_LIMIT;
        this.destroyDebounced = debounce(this.destroy, 150000, false, true);
    }
    requestFilePartFromWorker(alignedOffset_1, limit_1) {
        return __awaiter(this, arguments, void 0, function* (alignedOffset, limit, fromPreload = false) {
            const payload = {
                docId: Stream.getDocId(this.info),
                dcId: this.info.dcId,
                offset: alignedOffset,
                limit,
                accountNumber: this.info.accountNumber
            };
            const taskId = JSON.stringify(payload);
            const mtprotoMessagePort = getMtprotoMessagePort();
            let promises = deferredPromises.get(mtprotoMessagePort);
            if (!promises) {
                deferredPromises.set(mtprotoMessagePort, promises = {});
            }
            let deferred = promises[taskId];
            if (deferred) {
                return deferred.then((uploadFile) => uploadFile.bytes);
            }
            this.loadedOffsets.add(alignedOffset);
            deferred = promises[taskId] = deferredPromise();
            serviceMessagePort.invoke('requestFilePart', payload, undefined, mtprotoMessagePort, undefined, 60e3)
                .then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred)).finally(() => {
                if (promises[taskId] === deferred) {
                    delete promises[taskId];
                    if (!Object.keys(promises).length) {
                        deferredPromises.delete(mtprotoMessagePort);
                    }
                }
            });
            const bytesPromise = deferred.then((uploadFile) => uploadFile.bytes);
            if (USE_CACHE) {
                this.saveChunkToCache(bytesPromise, alignedOffset, limit);
                !fromPreload && this.preloadChunks(alignedOffset, PRELOAD_SIZE);
            }
            return bytesPromise;
        });
    }
    requestFilePartFromCache(alignedOffset, limit, fromPreload) {
        if (!USE_CACHE) {
            return Promise.resolve();
        }
        const key = this.getChunkKey(alignedOffset, limit);
        return cacheStorage.getFile(key).then((blob) => {
            return fromPreload ? new Uint8Array() : readBlobAsUint8Array(blob);
        }, (error) => {
            // cache miss (NO_ENTRY_FOUND) or any other failure — including a bare cache
            // timeout that rejects with `undefined` — must fall back to the worker, never throw
            if ((error === null || error === void 0 ? void 0 : error.type) === 'NO_ENTRY_FOUND') {
                return;
            }
        });
    }
    requestFilePart(alignedOffset, limit, fromPreload) {
        const promise = this.requestFilePartFromCache(alignedOffset, limit, fromPreload).then((bytes) => {
            return bytes || this.requestFilePartFromWorker(alignedOffset, limit, fromPreload);
        });
        if (TEST_SLOW) {
            return promise.then((bytes) => {
                log.warn('delaying chunk', alignedOffset, limit);
                return pause(3000).then(() => {
                    log.warn('releasing chunk', alignedOffset, limit);
                    return bytes;
                });
            });
        }
        return promise;
    }
    saveChunkToCache(deferred, alignedOffset, limit) {
        return deferred.then((bytes) => {
            const key = this.getChunkKey(alignedOffset, limit);
            const response = new Response(bytes);
            return cacheStorage.save({ entryName: key, response, size: bytes.length, contentType: 'application/octet-stream' });
        }).catch(() => { }); // best-effort cache write; a failed/cancelled chunk must not surface as an unhandled rejection
    }
    preloadChunk(offset) {
        if (this.loadedOffsets.has(offset)) {
            return;
        }
        this.loadedOffsets.add(offset);
        this.requestFilePart(offset, this.limitPart, true).catch(() => { }); // fire-and-forget read-ahead
    }
    preloadChunks(from, size) {
        if (!from) { // at the very start prime the file's last chunk (mp4 `moov`/duration usually lives there)
            if (this.info.size) {
                this.preloadChunk(alignOffset(this.info.size - 1, this.limitPart));
            }
            return;
        }
        // read ahead a window of `size` bytes from the current position; align the start to
        // the chunk grid so every preloaded offset is a valid (chunk-aligned) MTProto offset
        let offset = alignOffset(from, this.limitPart);
        let end = offset + size;
        if (end > this.info.size) {
            end = this.info.size;
        }
        for (; offset < end; offset += this.limitPart) {
            this.preloadChunk(offset);
        }
    }
    requestRange(range) {
        this.destroyDebounced();
        const possibleResponse = responseForSafariFirstRange(range, this.info.mimeType, this.info.size);
        if (possibleResponse) {
            return possibleResponse;
        }
        let [offset, end] = range;
        /* if(info.size > limitPart && isSafari && offset === limitPart) {
          //end = info.size - 1;
          //offset = info.size - 1 - limitPart;
          offset = info.size - (info.size % limitPart);
        } */
        const limit = end && end < this.limitPart ?
            Math.max(SMALLEST_CHUNK_LIMIT, alignLimit(end - offset + 1)) :
            this.limitPart;
        const alignedOffset = alignOffset(offset, limit);
        if (!end) {
            end = Math.min(offset + limit, this.info.size - 1);
        }
        let overflow;
        if (offset !== alignedOffset || end !== (alignedOffset + limit)) {
            overflow = end - alignedOffset - limit + 1;
        }
        const parts = Promise.all([
            this.requestFilePart(alignedOffset, limit),
            overflow > 0 && this.requestFilePart(alignedOffset + limit, limit)
        ]);
        return parts.then((parts) => {
            let ab = bufferConcats(...parts.filter(Boolean));
            // log.debug('[stream] requestFilePart result:', result);
            // if(isSafari) {
            if (offset !== alignedOffset || end !== (alignedOffset + limit)) {
                const sliceStart = offset - alignedOffset;
                const sliceEnd = end - alignedOffset + 1;
                ab = ab.slice(sliceStart, sliceEnd);
            }
            if (this.shouldPatchMp4 === true || this.shouldPatchMp4 === alignedOffset) {
                if (tryPatchMp4(ab)) {
                    this.shouldPatchMp4 = alignedOffset;
                }
            }
            // if(this.shouldPatchMp4) {
            //   tryPatchMp4(ab);
            // }
            const headers = {
                'Accept-Ranges': 'bytes',
                'Content-Range': `bytes ${offset}-${offset + ab.byteLength - 1}/${this.info.size || '*'}`,
                'Content-Length': `${ab.byteLength}`
            };
            if (this.info.mimeType) {
                headers['Content-Type'] = safeContentType(this.info.mimeType);
                headers['X-Content-Type-Options'] = 'nosniff';
            }
            // simulate slow connection
            // setTimeout(() => {
            return new Response(ab, {
                status: 206,
                statusText: 'Partial Content',
                headers
            });
            // }, 2.5e3);
        });
    }
    getChunkKey(alignedOffset, limit) {
        return this.id + '?offset=' + alignedOffset + '&limit=' + limit;
    }
    patchChromiumMp4() {
        this.shouldPatchMp4 = true;
    }
    static get(info) {
        var _a;
        return (_a = streams.get(this.getId(info))) !== null && _a !== void 0 ? _a : new Stream(info);
    }
    static getExisting(info) {
        return streams.get(this.getId(info));
    }
    static getId(info) {
        return `${info.accountNumber}-${this.getDocId(info)}`;
    }
    static getDocId(info) {
        return info.location.id;
    }
}
function parseInfo(params) {
    return JSON.parse(decodeURIComponent(params));
}
export default function onStreamFetch(event, params, search) {
    // Media elements fetch with mode 'cors'/'no-cors'; a navigation or an iframe from
    // another origin is never a legitimate way into this endpoint, and it is the only
    // way its response could be rendered as a document.
    if (event.request.mode === 'navigate') {
        event.respondWith(new Response('', { status: 403, statusText: 'Forbidden' }));
        return;
    }
    function performRequest() {
        return __awaiter(this, void 0, void 0, function* () {
            const range = parseRange(event.request.headers.get('Range'));
            const info = parseInfo(params);
            const client = yield ctx.clients.get(event.clientId);
            // Theoretically should never happen otherwise
            if ((client === null || client === void 0 ? void 0 : client.type) === 'window')
                info.accountNumber = getCurrentAccountFromURL(client.url);
            const stream = Stream.get(info);
            if (search === '_crbug1250841') {
                stream.patchChromiumMp4();
            }
            return stream.requestRange(range);
        });
    }
    // log.debug('[stream]', url, offset, end);
    event.respondWith(Promise.race([
        timeout(45 * 1000),
        performRequest()
    ]));
}
export function toggleStreamInUse({ url, inUse, accountNumber }) {
    [url] = url.split('?');
    const needle = 'stream/';
    const index = url.indexOf(needle);
    const info = parseInfo(url.slice(index + needle.length));
    info.accountNumber = accountNumber;
    // only create a stream when marking it in use; releasing one that was already
    // destroyed (e.g. by the idle debounce) must not resurrect a zombie stream
    const stream = inUse ? Stream.get(info) : Stream.getExisting(info);
    stream === null || stream === void 0 ? void 0 : stream.toggleInUse(inUse);
}
function responseForSafariFirstRange(range, mimeType, size) {
    if (range[0] === 0 && range[1] === 1) {
        return new Response(new Uint8Array(2).buffer, {
            status: 206,
            statusText: 'Partial Content',
            headers: {
                'Accept-Ranges': 'bytes',
                'Content-Range': `bytes 0-1/${size || '*'}`,
                'Content-Length': '2',
                'Content-Type': mimeType || 'video/mp4'
            }
        });
    }
    return null;
}
/* const STREAM_CHUNK_UPPER_LIMIT = 256 * 1024;
const SMALLEST_CHUNK_LIMIT = 256 * 4; */
/* const STREAM_CHUNK_UPPER_LIMIT = 1024 * 1024;
const SMALLEST_CHUNK_LIMIT = 1024 * 4; */
const STREAM_CHUNK_MIDDLE_LIMIT = 512 * 1024;
const STREAM_CHUNK_UPPER_LIMIT = 1024 * 1024;
// MTProto's upload.getFile requires `limit` to be a multiple of 4 KB and to divide 1 MB
const SMALLEST_CHUNK_LIMIT = 4 * 1024;
export function parseRange(header) {
    if (!header)
        return [0, 0];
    const [, chunks] = header.split('=');
    const ranges = chunks.split(', ');
    const [offset, end] = ranges[0].split('-');
    return [+offset, +end || 0];
}
function alignOffset(offset, base = SMALLEST_CHUNK_LIMIT) {
    return offset - (offset % base);
}
function alignLimit(limit) {
    // smallest power of two >= limit, without the floating-point error of Math.log
    return limit <= 1 ? 1 : Math.pow(2, (32 - Math.clz32(limit - 1)));
}
