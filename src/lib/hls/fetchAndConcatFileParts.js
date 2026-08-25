import readBlobAsUint8Array from '@helpers/blob/readBlobAsUint8Array';
import CacheStorageController from '@lib/files/cacheStorage';
import {RequestSynchronizer} from '@lib/hls/requestSynchronizer';
import {serviceMessagePort} from '@lib/serviceWorker/index.service';
const cacheStorage = new CacheStorageController('cachedHlsStreamChunks');
const requestSynchronizer = new RequestSynchronizer();
export async function fetchAndConcatFileParts(params, ranges) {
    const fileParts = [];
    let totalLength = 0;
    for(const range of ranges) {
        const bytes = await requestSynchronizer.performRequest(getChunkFilename(params, range), () => fetchFilePart(params, range));
        totalLength += bytes.length;
        fileParts.push(bytes);
    }
    if(fileParts.length === 1)
        return fileParts[0];
    const result = new Uint8Array(totalLength);
    let currentOffset = 0;
    for(const part of fileParts) {
        result.set(part, currentOffset);
        currentOffset += part.length;
    }
    return result;
}
async function fetchFilePart(params, range) {
    try {
        // throw '';
        const filename = getChunkFilename(params, range);
        const blob = await cacheStorage.getFile(filename, 'blob');
        const bytes = await readBlobAsUint8Array(blob);
        return bytes;
    }
    catch(_a) {
        const {bytes} = await serviceMessagePort.invoke('requestFilePart', Object.assign(Object.assign({}, params), range));
        saveChunkToCache(bytes, params, range);
        return bytes;
    }
}
function getChunkFilename(params, range) {
    return `${params.accountNumber}-${params.docId}?offset=${range.offset}&limit=${range.limit}`;
}
async function saveChunkToCache(bytes, params, range) {
    const filename = getChunkFilename(params, range);
    const response = new Response(bytes);
    await cacheStorage.save({entryName: filename, response, size: bytes.length, contentType: 'application/octet-stream'});
}
