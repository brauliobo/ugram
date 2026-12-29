import apiManagerProxy from '@lib/apiManagerProxy';
import { isObjectURL } from '@helpers/objectUrlUtils';
import { forgetLoadedURL } from '@helpers/dom/loadedUrlCache';
import Modes from '@config/modes';
let pendingPinUpdates = [];
let pendingTouchURLs = new Set();
let touchFlushScheduled = false;
function queuePinUpdate(update) {
    pendingPinUpdates.push(update);
    if(pendingPinUpdates.length > 1) {
        return;
    }
    queueMicrotask(() => {
        const updates = pendingPinUpdates;
        pendingPinUpdates = [];
        apiManagerProxy.invokeVoid('updateObjectURLPins', updates);
    });
}
export function touchSharedObjectURL(url) {
    if(!isObjectURL(url) || Modes.noObjectUrlRevoke || typeof apiManagerProxy.invokeVoid !== 'function') {
        return;
    }
    pendingTouchURLs.add(url);
    if(touchFlushScheduled) {
        return;
    }
    touchFlushScheduled = true;
    queueMicrotask(() => {
        const urls = [...pendingTouchURLs];
        pendingTouchURLs = new Set();
        touchFlushScheduled = false;
        if(urls.length) {
            apiManagerProxy.invokeVoid('touchSharedObjectURLs', urls);
        }
    });
}
export function createObjectURL(blob) {
    return URL.createObjectURL(blob);
}
// * Deliberately NOT gated behind Modes.noObjectUrlRevoke: this only ever
// * revokes URLs minted in this tab (a blob URL can only be revoked in the
// * realm that created it, so a worker-minted one would be a no-op here), and
// * those are one-off previews whose disposal is a plain leak fix.
export function revokeObjectURL(url) {
    if (isObjectURL(url)) {
        forgetLoadedURL(url);
        URL.revokeObjectURL(url);
    }
}
// * Keeps a worker-owned shared blob URL alive for a consumer that needs the
// * URL itself to stay resolvable — a playing media element, MediaSession
// * artwork, wallpaper CSS — even after the worker-side LRU evicts it.
// * Plain <img> consumers don't need this: the decoded bitmap survives
// * revocation, and a later re-render re-requests the URL from the worker.
export function pinObjectURL(url) {
    // * nothing is revoked under the kill switch, so pins are pointless traffic
    if (!isObjectURL(url) || Modes.noObjectUrlRevoke) {
        return () => { };
    }
    let pinned = true;
    queuePinUpdate({ url, active: true });
    return () => {
        if (pinned) {
            pinned = false;
            queuePinUpdate({ url, active: false });
        }
    };
}
export class ObjectURLScope {
    constructor() {
        this.urls = new Set();
    }
    create(blob) {
        return this.add(createObjectURL(blob));
    }
    add(url) {
        if (isObjectURL(url)) {
            this.urls.add(url);
        }
        return url;
    }
    release(url) {
        if (this.urls.delete(url)) {
            revokeObjectURL(url);
        }
    }
    dispose() {
        for (const url of this.urls) {
            revokeObjectURL(url);
        }
        this.urls.clear();
    }
}
export function createSharedObjectURL(blob, owner) {
    return apiManagerProxy.invoke('createSharedObjectURL', { blob, owner });
}
export function setSharedObjectURL(owner, url) {
    apiManagerProxy.invokeVoid('setSharedObjectURL', { owner, url });
}
export function releaseSharedObjectURL(owner, url) {
    if (isObjectURL(url)) {
        apiManagerProxy.invokeVoid('releaseSharedObjectURL', { owner, url });
    }
}
export function addSharedObjectURLUpdateListener(listener) {
    return apiManagerProxy.addSharedObjectURLUpdateListener(listener);
}
