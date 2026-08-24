import { createMemo, createRenderEffect, createRoot, onCleanup } from 'solid-js';
import { createStore } from 'solid-js/store';
import pickKeys from '@helpers/object/pickKeys';
import { requestRAF } from '@helpers/solid/requestRAF';
const NULL_KEY = {};
const map = new WeakMap();
const createSizeRoot = (element) => createRoot(dispose => {
    const [store, setStore] = createStore({ width: 0, height: 0 });
    createRenderEffect(() => {
        if (!element())
            return;
        setStore(pickKeys(element().getBoundingClientRect(), ['width', 'height']));
        let callback, isQueued = false;
        const resizeObserver = new ResizeObserver(([entry]) => {
            const boxSize = entry.borderBoxSize[0];
            if (!boxSize)
                return;
            callback = () => setStore({
                width: boxSize.inlineSize,
                height: boxSize.blockSize
            });
            if (isQueued)
                return;
            isQueued = true;
            requestRAF(() => {
                callback === null || callback === void 0 ? void 0 : callback();
                callback = undefined;
                isQueued = false;
            });
        });
        resizeObserver.observe(element());
        onCleanup(() => {
            resizeObserver.disconnect();
        });
    });
    return {
        count: 0,
        store,
        dispose
    };
});
export default function useElementSize(element) {
    const root = createMemo(() => {
        const key = element() || NULL_KEY;
        const root = map.get(key) || createSizeRoot(element);
        if (!map.has(key))
            map.set(key, root);
        root.count++;
        onCleanup(() => {
            root.count--;
            if (!root.count) {
                root.dispose();
                map.delete(key);
            }
        });
        return root;
    });
    return {
        get width() {
            return root().store.width;
        },
        get height() {
            return root().store.height;
        }
    };
}
