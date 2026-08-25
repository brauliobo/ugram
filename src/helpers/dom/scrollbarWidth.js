import { observeResize } from '@components/resizeObserver';
let currentScrollbarWidth = 0;
let initialized = false;
const listeners = new Set();
function init() {
    initialized = true;
    const outer = document.createElement('div');
    outer.id = 'scrollbar-width';
    outer.style.cssText = 'position:fixed;top:-200px;left:-200px;width:100px;height:100px;overflow:scroll;visibility:hidden;pointer-events:none;opacity:0;';
    const inner = document.createElement('div');
    inner.style.cssText = 'width:100%;height:200px;';
    outer.appendChild(inner);
    document.documentElement.appendChild(outer);
    function measure() {
        const nextScrollbarWidth = outer.offsetWidth - outer.clientWidth;
        if(nextScrollbarWidth === currentScrollbarWidth) {
            return;
        }

        currentScrollbarWidth = nextScrollbarWidth;
        [...listeners].forEach((listener) => listener(currentScrollbarWidth));
    }
    measure();
    // When macOS switches scrollbar mode, inner div resizes → callback fires
    observeResize(inner, measure);
}
const scrollbarWidth = () => {
    if(!initialized) {
        init();
    }
    return currentScrollbarWidth;
};
scrollbarWidth.subscribe = (listener) => {
    if(!initialized) {
        init();
    }

    listeners.add(listener);
    let subscribed = true;
    return () => {
        if(!subscribed) {
            return;
        }

        subscribed = false;
        listeners.delete(listener);
    };
};
export default scrollbarWidth;
