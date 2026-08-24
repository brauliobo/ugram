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
import { serviceMessagePort } from '@lib/serviceWorker/index.service';
import { ctx, swLog } from '@lib/hls/common';
import { createHlsVideoSource } from '@lib/hls/createHlsVideoSource';
export function onHlsPlaylistFetch(event, params, search) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const deferred = deferredPromise();
        event.respondWith(deferred);
        try {
            const options = JSON.parse(decodeURIComponent(params));
            const client = yield ctx.clients.get(event.clientId);
            const accountNumber = getCurrentAccountFromURL(client.url);
            const docId = (_a = options.location) === null || _a === void 0 ? void 0 : _a.id;
            const altDocs = yield serviceMessagePort.invoke('requestAltDocsByDoc', { docId, accountNumber });
            if (!altDocs)
                throw new Error('No alt docs found for document');
            const videoSource = createHlsVideoSource(altDocs);
            if (!videoSource)
                throw new Error('Failed to create video source for hls streaming');
            deferred.resolve(new Response(videoSource));
        }
        catch (e) {
            deferred.resolve(get500ErrorResponse());
            swLog.error(e);
        }
    });
}
