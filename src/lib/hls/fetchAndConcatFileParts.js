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
import CacheStorageController from '@lib/files/cacheStorage';
import { RequestSynchronizer } from '@lib/hls/requestSynchronizer';
import { serviceMessagePort } from '@lib/serviceWorker/index.service';
const cacheStorage = new CacheStorageController('cachedHlsStreamChunks');
const requestSynchronizer = new RequestSynchronizer();
export function fetchAndConcatFileParts(params, ranges) {
    return __awaiter(this, void 0, void 0, function* () {
        const fileParts = [];
        let totalLength = 0;
        for (const range of ranges) {
            const bytes = yield requestSynchronizer.performRequest(getChunkFilename(params, range), () => fetchFilePart(params, range));
            totalLength += bytes.length;
            fileParts.push(bytes);
        }
        if (fileParts.length === 1)
            return fileParts[0];
        const result = new Uint8Array(totalLength);
        let currentOffset = 0;
        for (const part of fileParts) {
            result.set(part, currentOffset);
            currentOffset += part.length;
        }
        return result;
    });
}
function fetchFilePart(params, range) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            // throw '';
            const filename = getChunkFilename(params, range);
            const blob = yield cacheStorage.getFile(filename, 'blob');
            const bytes = yield readBlobAsUint8Array(blob);
            return bytes;
        }
        catch (_a) {
            const { bytes } = yield serviceMessagePort.invoke('requestFilePart', Object.assign(Object.assign({}, params), range));
            saveChunkToCache(bytes, params, range);
            return bytes;
        }
    });
}
function getChunkFilename(params, range) {
    return `${params.accountNumber}-${params.docId}?offset=${range.offset}&limit=${range.limit}`;
}
function saveChunkToCache(bytes, params, range) {
    return __awaiter(this, void 0, void 0, function* () {
        const filename = getChunkFilename(params, range);
        const response = new Response(bytes);
        yield cacheStorage.save({ entryName: filename, response, size: bytes.length, contentType: 'application/octet-stream' });
    });
}
