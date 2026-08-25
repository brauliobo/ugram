import {log, serviceMessagePort} from '@lib/serviceWorker/index.service';
const deferred = {};
function parseFormData(formData) {
    return {
        files: formData.getAll('files'),
        title: formData.get('title'),
        text: formData.get('text'),
        url: formData.get('url')
    };
}
async function processShareEvent(formData, clientId) {
    var _a;
    try {
        log('share data', formData);
        const data = parseFormData(formData);
        ((_a = deferred[clientId]) !== null && _a !== void 0 ? _a : (deferred[clientId] = [])).push(data);
    }
    catch(err) {
        log.warn('something wrong with the data', err);
    }
}
;
export function checkWindowClientForDeferredShare(windowClient) {
    const arr = deferred[windowClient.id];
    if(!arr) {
        return;
    }
    delete deferred[windowClient.id];
    log('releasing share events to client:', windowClient.id, 'length:', arr.length);
    arr.forEach((data) => {
        serviceMessagePort.invokeVoid('share', data, windowClient);
    });
}
export default function onShareFetch(event, params) {
    const promise = event.request.formData()
        .then((formData) => {
        processShareEvent(formData, event.resultingClientId);
        return Response.redirect('..');
    });
    event.respondWith(promise);
}
