import { createMemo, createRoot, onCleanup } from 'solid-js';
const cache = new Map();
export default function useDynamicCachedValue(cacheKey, factory) {
    return createMemo(() => {
        const currentKey = cacheKey();
        let entry = cache.get(currentKey);
        if (!entry) {
            entry = { count: 0, factory };
            entry.value = createRoot((dispose) => {
                entry.dispose = dispose;
                return factory();
            });
            cache.set(currentKey, entry);
        }
        ++entry.count;
        onCleanup(() => {
            if (!--entry.count) {
                entry.dispose();
                cache.delete(currentKey);
            }
        });
        return entry.value;
    });
}
