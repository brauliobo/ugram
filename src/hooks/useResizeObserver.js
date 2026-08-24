import { onCleanup } from 'solid-js';
import { requestRAF } from '@helpers/solid/requestRAF';
export function useResizeObserver() {
    const callbacks = new Map();
    const queuedCallbacks = new Map();
    const observer = new ResizeObserver(entries => {
        for (const entry of entries) {
            if (!queuedCallbacks.has(entry.target))
                requestRAF(() => {
                    const cb = queuedCallbacks.get(entry.target);
                    queuedCallbacks.delete(entry.target);
                    cb === null || cb === void 0 ? void 0 : cb();
                });
            queuedCallbacks.set(entry.target, () => {
                const cb = callbacks.get(entry.target);
                const boxSize = entry.borderBoxSize[0];
                if (cb && boxSize) {
                    cb({
                        entry,
                        size: { width: boxSize.inlineSize, height: boxSize.blockSize }
                    });
                }
            });
        }
    });
    onCleanup(() => {
        observer.disconnect();
        callbacks.clear();
        queuedCallbacks.clear();
    });
    return (el, cb) => {
        callbacks.set(el, cb);
        observer.observe(el);
        onCleanup(() => {
            callbacks.delete(el);
            observer.unobserve(el);
        });
    };
}
