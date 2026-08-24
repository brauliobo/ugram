import { observeResize } from '@components/resizeObserver';
import { createEffect, onCleanup } from 'solid-js';
export function useObserveResize(el, callback) {
    createEffect(() => {
        const element = el();
        if (!element)
            return;
        const unobserve = observeResize(element, callback);
        onCleanup(() => void unobserve());
    });
}
