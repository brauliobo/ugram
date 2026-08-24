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
import { get500ErrorResponse } from '@lib/serviceWorker/errors';
import { parseRange } from '@lib/serviceWorker/stream';
import { fetchAndConcatFileParts } from '@lib/hls/fetchAndConcatFileParts';
import { swLog } from '@lib/hls/common';
import { splitRangeForGettingFileParts } from '@lib/hls/splitRangeForGettingFileParts';
const ctx = self;
export function onHlsStreamFetch(event, inParams, search) {
    return __awaiter(this, void 0, void 0, function* () {
        const deferred = deferredPromise();
        event.respondWith(deferred);
        try {
            const { docId, dcId, size, mimeType } = JSON.parse(decodeURIComponent(inParams));
            const range = parseRange(event.request.headers.get('Range'));
            const client = yield ctx.clients.get(event.clientId);
            const accountNumber = getCurrentAccountFromURL(client.url);
            const [lowerBound, upperBound] = range;
            const { ranges, alignedLowerBound } = splitRangeForGettingFileParts(lowerBound, upperBound);
            const filePart = yield fetchAndConcatFileParts({ docId, dcId, accountNumber }, ranges);
            const headers = {
                'Accept-Ranges': 'bytes',
                'Content-Range': `bytes ${range[0]}-${range[1]}/${size || '*'}`,
                'Content-Length': `${upperBound - lowerBound + 1}`
            };
            headers['Content-Type'] = mimeType;
            const resultingBuffer = filePart.slice(lowerBound - alignedLowerBound, upperBound - alignedLowerBound + 1);
            deferred.resolve(new Response(resultingBuffer, {
                status: 206,
                statusText: 'Partial Content',
                headers
            }));
        }
        catch (e) {
            deferred.resolve(get500ErrorResponse());
            swLog.error(e);
        }
    });
}
