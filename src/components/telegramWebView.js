import EventListenerBase from '@helpers/eventListenerBase';
const weakMap = new WeakMap();
window.addEventListener('message', (e) => {
    var _a;
    (_a = weakMap.get(e.source)) === null || _a === void 0 ? void 0 : _a.onMessage(e.origin, e.data);
});
export default class TelegramWebView extends EventListenerBase {
    constructor({ url, sandbox, allow, html, origin, onLoad }) {
        super(false);
        this.onTelegramWebViewEvent = ({ eventType, eventData }) => {
            if (eventData === '') {
                eventData = undefined;
            }
            // console.log('onTelegramWebViewEvent', eventType, eventData);
            this.dispatchEvent(eventType, eventData);
        };
        const iframe = this.iframe = document.createElement('iframe');
        if (url)
            iframe.src = url;
        if (sandbox)
            iframe.setAttribute('sandbox', sandbox);
        if (allow)
            iframe.allow = allow;
        if (html)
            this.html = html;
        if (origin)
            this.origin = origin;
        if (onLoad) {
            this.onLoad = onLoad;
            iframe.addEventListener('load', onLoad, { once: true });
        }
    }
    // ! `origin` is set only for a frame the server asked to keep on the origin it was opened at
    // ! (`webViewResultUrl.same_origin`) — the WindowProxy keeps its identity across a cross-origin
    // ! navigation, so without this the document that replaced it would inherit the bridge, and with
    // ! it the privileges of the bot the frame was opened for
    setOrigin(origin) {
        this.origin = origin;
    }
    onMessage(origin, data) {
        if (this.origin && origin !== this.origin) {
            return;
        }
        this.onTelegramWebViewEvent(JSON.parse(data));
    }
    onMount() {
        // ! the WindowProxy stays the same object across the srcdoc navigation, so registering
        // ! before assigning it keeps the bridge working and avoids missing an early event
        // ! from the frame
        const contentWindow = this.iframe.contentWindow;
        if(contentWindow) {
            this.mountedWindow = contentWindow;
            weakMap.set(contentWindow, this);
        }
        if (this.html) {
            // ! never write into contentWindow.document — a no-src iframe inherits this origin,
            // ! which would run the embedded third-party scripts as web.telegram.org
            this.iframe.srcdoc = this.html;
        }
    }
    destroy() {
        this.cleanup();
        const contentWindow = this.mountedWindow || this.iframe.contentWindow;
        if(contentWindow) {
            weakMap.delete(contentWindow);
        }
        this.mountedWindow = undefined;
        this.iframe.removeEventListener('load', this.onLoad);
    }
    dispatchWebViewEvent(eventType, eventData) {
        var _a;
        if (((_a = this.lastDispatchedWebViewEvent) === null || _a === void 0 ? void 0 : _a.type) !== eventType) {
            this.lastDispatchedWebViewEvent = { type: eventType, count: 0 };
        }
        ++this.lastDispatchedWebViewEvent.count;
        // ! targeting the origin makes the browser drop the event when the frame has navigated away —
        // ! otherwise an answer to a request the mini app made (its location, the clipboard, a custom
        // ! method result) would be handed to whatever document occupies the frame by the time it arrives
        this.iframe.contentWindow?.postMessage(JSON.stringify({
            eventType,
            eventData
        }), this.origin || '*');
    }
}
