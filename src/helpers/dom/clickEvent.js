import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import simulateEvent from '@helpers/dom/dispatchEvent';
import { getAppWindow, onAppWindowChange } from '@helpers/appWindow';
let lastMouseDownElement;
const onGlobalMouseDown = (e) => {
    lastMouseDownElement = e.target;
    // if((lastMouseDownElement as any)?.cancelMouseDown) {
    if (lastMouseDownElement === null || lastMouseDownElement === void 0 ? void 0 : lastMouseDownElement.closest('[cancel-mouse-down]')) {
        e.preventDefault();
    }
};
// The desktop `attachClickEvent` path suppresses any click whose target !== the last mousedown target
// (`hasMouseMovedSinceDown`). That tracker MUST listen on the document the app currently lives in —
// otherwise, while the client is popped out into a Document PiP window, mousedowns there never update
// `lastMouseDownElement` and EVERY real (isTrusted) click in the pip is swallowed. Re-bind to the
// active app window's document, following the client into / out of the pip.
let mouseDownDocument;
const bindMouseDownTracker = (win) => {
    mouseDownDocument === null || mouseDownDocument === void 0 ? void 0 : mouseDownDocument.removeEventListener('mousedown', onGlobalMouseDown);
    mouseDownDocument = win.document;
    mouseDownDocument.addEventListener('mousedown', onGlobalMouseDown);
};
bindMouseDownTracker(getAppWindow());
onAppWindowChange((win) => bindMouseDownTracker(win));
export function hasMouseMovedSinceDown(e, container) {
    if (e.isTrusted && e.type === 'click' && e.target !== lastMouseDownElement) {
        if (container && lastMouseDownElement instanceof Node && container.contains(lastMouseDownElement)) {
            return false;
        }
        return true;
    }
}
export const CLICK_EVENT_NAME = (IS_TOUCH_SUPPORTED ? 'mousedown' : 'click');
export function attachClickEvent(elem, callback, options = {}) {
    const add = options.listenerSetter ? options.listenerSetter.add(elem) : elem.addEventListener.bind(elem);
    const remove = options.listenerSetter ? options.listenerSetter.removeManual.bind(options.listenerSetter, elem) : elem.removeEventListener.bind(elem);
    options.touchMouseDown = true;
    /* if(options.touchMouseDown && CLICK_EVENT_NAME === 'touchend') {
      add('mousedown', callback, options);
    } else if(CLICK_EVENT_NAME === 'touchend') {
      const o = {...options, once: true};
  
      const onTouchStart = (e: TouchEvent) => {
        const onTouchMove = (e: TouchEvent) => {
          remove('touchmove', onTouchMove, o);
          remove('touchend', onTouchEnd, o);
        };
  
        const onTouchEnd = (e: TouchEvent) => {
          remove('touchmove', onTouchMove, o);
          callback(e);
          if(options.once) {
            remove('touchstart', onTouchStart);
          }
        };
  
        add('touchend', onTouchEnd, o);
        add('touchmove', onTouchMove, o);
      };
  
      add('touchstart', onTouchStart);
    } else {
      add(CLICK_EVENT_NAME, callback, options);
    } */
    if (options.cancelMouseDown) {
        elem.setAttribute('cancel-mouse-down', '');
        // (elem as any).cancelMouseDown = true;
    }
    if (CLICK_EVENT_NAME === 'click' && !options.ignoreMove) {
        const cb = callback;
        callback = (e) => {
            if (hasMouseMovedSinceDown(e, elem)) {
                return;
            }
            cb(e);
        };
    }
    add(CLICK_EVENT_NAME, callback, options);
    // @ts-ignore
    return () => remove(CLICK_EVENT_NAME, callback, options);
}
// export function detachClickEvent(elem: HTMLElement | Window, callback: (e: /* TouchEvent |  */MouseEvent) => void, options?: AddEventListenerOptions) {
//   // if(CLICK_EVENT_NAME === 'touchend') {
//   //   elem.removeEventListener('touchstart', callback, options);
//   // } else {
//   elem.removeEventListener(CLICK_EVENT_NAME, callback as any, options);
//   // }
// }
export function simulateClickEvent(elem) {
    simulateEvent(elem, CLICK_EVENT_NAME);
}
