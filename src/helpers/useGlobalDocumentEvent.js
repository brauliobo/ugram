import { onCleanup } from 'solid-js';
import { bindActiveWindowListener } from '@helpers/appWindow';
const eventsMap = new Map;
export function registerGlobalDocumentEvent(eventName, callback) {
    const value = eventsMap.get(eventName) || {
        callbacks: [],
        listener: (e) => {
            value.callbacks.forEach(clb => clb(e));
        }
    };
    if (!eventsMap.has(eventName)) {
        eventsMap.set(eventName, value);
        // Re-bind to the active window's document on every PiP enter/exit so the swipe directive
        // keeps receiving pointer/touch events when the client is popped into a Document PiP window.
        value.dispose = bindActiveWindowListener((w) => w.document, eventName, value.listener);
    }
    value.callbacks.push(callback);
    return {
        cleanup: () => {
            var _a;
            value.callbacks = value.callbacks.filter(clb => clb !== callback);
            if (value.callbacks.length)
                return;
            eventsMap.delete(eventName);
            (_a = value.dispose) === null || _a === void 0 ? void 0 : _a.call(value);
        }
    };
}
export default function useGlobalDocumentEvent(eventName, callback) {
    const { cleanup } = registerGlobalDocumentEvent(eventName, callback);
    onCleanup(cleanup);
}
;
