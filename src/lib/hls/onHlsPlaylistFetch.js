import deferredPromise from '@helpers/cancellablePromise';
import {getCurrentAccountFromURL} from '@lib/accounts/getCurrentAccountFromURL';
import {get500ErrorResponse} from '@lib/serviceWorker/errors';
import {serviceMessagePort} from '@lib/serviceWorker/index.service';
import {ctx, swLog} from '@lib/hls/common';
import {createHlsVideoSource} from '@lib/hls/createHlsVideoSource';
export async function onHlsPlaylistFetch(event, params, search) {
    var _a;
    const deferred = deferredPromise();
    event.respondWith(deferred);
    try {
        const options = JSON.parse(decodeURIComponent(params));
        const client = await ctx.clients.get(event.clientId);
        const accountNumber = getCurrentAccountFromURL(client.url);
        const docId = (_a = options.location) === null || _a === void 0 ? void 0 : _a.id;
        const altDocs = await serviceMessagePort.invoke('requestAltDocsByDoc', {docId, accountNumber});
        if(!altDocs)
            throw new Error('No alt docs found for document');
        const videoSource = createHlsVideoSource(altDocs);
        if(!videoSource)
            throw new Error('Failed to create video source for hls streaming');
        deferred.resolve(new Response(videoSource));
    }
    catch(e) {
        deferred.resolve(get500ErrorResponse());
        swLog.error(e);
    }
}
