import { onCleanup } from 'solid-js';
export function subscribeOn(obj) {
    return ((event, callback, options) => {
        // @ts-ignore
        obj.addEventListener(event, callback, options);
        onCleanup(() => {
            // @ts-ignore
            obj.removeEventListener(event, callback, options);
        });
    });
}
