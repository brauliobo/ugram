import { IS_PREVIEW } from '@config/debug';
/*
 * The preview tab runs permanently hidden, and Chrome throttles DOM timers in
 * hidden tabs down to one wake-up per minute (or freezes them outright) — so
 * every setTimeout-driven flow (transitions, queues, previewRaf's rAF shim)
 * eventually stalls. Worker threads are exempt from that throttling, so under
 * the preview flag every window timer is re-driven by a tiny inline worker:
 * the page executes timer callbacks in response to worker messages, which are
 * delivered immediately regardless of visibility.
 *
 * The Page Visibility API is spoofed to 'visible' as well, so the app never
 * pauses media, animations or polling the way it would in a real background
 * tab. Must be imported before any other module (see src/index.ts) so no code
 * captures the native timers. Production builds fold all of this away.
 */
if (IS_PREVIEW && typeof (window) !== 'undefined') {
    const workerSource = `
    var timers = {};
    onmessage = function(e) {
      var d = e.data;
      if(d.type === 'timeout') timers[d.id] = setTimeout(function() { delete timers[d.id]; postMessage(d.id); }, d.delay);
      else if(d.type === 'interval') timers[d.id] = setInterval(function() { postMessage(d.id); }, d.delay);
      else if(d.type === 'clear') { clearTimeout(timers[d.id]); clearInterval(timers[d.id]); delete timers[d.id]; }
    };
  `;
    const workerUrl = URL.createObjectURL(new Blob([workerSource], { type: 'application/javascript' }));
    const worker = new Worker(workerUrl);
    URL.revokeObjectURL(workerUrl);
    const timers = new Map();
    let autoIncrement = 0;
    const set = (type, callback, delay, args) => {
        const id = ++autoIncrement;
        timers.set(id, { callback, args, isInterval: type === 'interval' });
        worker.postMessage({ type, id, delay: delay || 0 });
        return id;
    };
    const clear = (id) => {
        if (!timers.delete(id)) {
            return;
        }
        worker.postMessage({ type: 'clear', id });
    };
    worker.addEventListener('message', (e) => {
        const id = e.data;
        const timer = timers.get(id);
        if (!timer) {
            return;
        }
        if (!timer.isInterval) {
            timers.delete(id);
        }
        if (typeof (timer.callback) === 'function') {
            timer.callback(...timer.args);
        }
    });
    window.setTimeout = ((callback, delay, ...args) => set('timeout', callback, delay, args));
    window.setInterval = ((callback, delay, ...args) => set('interval', callback, delay, args));
    window.clearTimeout = window.clearInterval = clear;
    window.requestIdleCallback = ((callback) => {
        return window.setTimeout(() => callback({ didTimeout: false, timeRemaining: () => 50 }), 1);
    });
    window.cancelIdleCallback = clear;
    // * pretend the tab is visible and focused, so nothing pauses itself
    const defineGetter = (object, property, value) => {
        try {
            Object.defineProperty(object, property, { get: () => value, configurable: true });
        }
        catch (_a) { }
    };
    defineGetter(document, 'hidden', false);
    defineGetter(document, 'visibilityState', 'visible');
    document.hasFocus = () => true;
    const swallowEvent = (e) => e.stopImmediatePropagation();
    document.addEventListener('visibilitychange', swallowEvent, true);
    window.addEventListener('visibilitychange', swallowEvent, true);
    // * Chrome defers raster decoding in hidden tabs, so img.decode() never
    // * resolves there — wait for the load event instead
    HTMLImageElement.prototype.decode = function () {
        return new Promise((resolve, reject) => {
            if (this.complete) {
                if (this.naturalWidth)
                    resolve();
                else
                    reject(new DOMException('broken image', 'EncodingError'));
                return;
            }
            this.addEventListener('load', () => resolve(), { once: true });
            this.addEventListener('error', () => reject(new DOMException('broken image', 'EncodingError')), { once: true });
        });
    };
}
