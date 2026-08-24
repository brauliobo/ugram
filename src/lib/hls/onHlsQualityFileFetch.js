var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import deferredPromise from '@helpers/cancellablePromise';
import { getCurrentAccountFromURL } from '@lib/accounts/getCurrentAccountFromURL';
import CacheStorageController from '@lib/files/cacheStorage';
import { get500ErrorResponse } from '@lib/serviceWorker/errors';
import { serviceMessagePort } from '@lib/serviceWorker/index.service';
import { ctx, swLog } from '@lib/hls/common';
import { RequestSynchronizer } from '@lib/hls/requestSynchronizer';
const cacheStorage = new CacheStorageController('cachedHlsQualityFiles');
const requestSynchronizer = new RequestSynchronizer();
export function onHlsQualityFileFetch(event, params, search) {
    return __awaiter(this, void 0, void 0, function* () {
        const deferred = deferredPromise();
        event.respondWith(deferred);
        try {
            const docId = params;
            const client = yield ctx.clients.get(event.clientId);
            const accountNumber = getCurrentAccountFromURL(client.url);
            const result = yield requestSynchronizer.performRequest(getHlsQualityCacheFilename(docId), () => fetchAndProcessQualityFile(docId, accountNumber));
            deferred.resolve(new Response(result));
        }
        catch (e) {
            deferred.resolve(get500ErrorResponse());
            swLog.error(e);
        }
    });
}
function fetchAndProcessQualityFile(docId, accountNumber) {
    return __awaiter(this, void 0, void 0, function* () {
        const file = yield getHlsQualityFile(docId, accountNumber);
        const fileString = yield file.text();
        const replacedContent = yield replaceQualityFileWithLocalURLs(fileString, accountNumber);
        return replacedContent;
    });
}
function getHlsQualityCacheFilename(docId) {
    return `hls_quality_${docId}`;
}
function getHlsQualityFile(docId, accountNumber) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            // throw '';
            const file = yield cacheStorage.getFile(getHlsQualityCacheFilename(docId));
            swLog.info('using cached quality file', docId);
            return file;
        }
        catch (_a) {
            swLog.info('fetching quality file', docId);
            const file = yield serviceMessagePort.invoke('downloadDoc', { docId, accountNumber });
            cacheStorage.saveFile(getHlsQualityCacheFilename(docId), file);
            return file;
        }
    });
}
function replaceQualityFileWithLocalURLs(fileString, accountNumber) {
    return __awaiter(this, void 0, void 0, function* () {
        const regex = 'mtproto:(\\d+)';
        const match = fileString.match(new RegExp(regex));
        if (!match)
            throw new Error('Wrong Hls quality file format');
        const targetDocId = match[1];
        swLog.info('targetDocId', targetDocId);
        if (!targetDocId)
            throw new Error('Wrong Hls quality file format');
        const doc = yield serviceMessagePort.invoke('requestDoc', { docId: targetDocId, accountNumber });
        const params = {
            docId: targetDocId,
            dcId: doc.dc_id,
            size: doc.size,
            mimeType: doc.mime_type
        };
        const pathname = `hls_stream/${encodeURIComponent(JSON.stringify(params))}`;
        const targetFileURL = new URL(pathname, location.origin).toString();
        const replacedContent = fileString.replace(new RegExp(regex, 'g'), targetFileURL);
        return replacedContent;
    });
}
