import { createRoot } from 'solid-js';
export function wrapSolidComponent(component, middleware) {
    let dispose;
    let el = createRoot((dispose_) => {
        dispose = dispose_;
        return component();
    });
    if (typeof el === 'function') {
        el = el();
    }
    middleware.onClean(dispose);
    return el;
}
