import { createContext, onCleanup, children, createRenderEffect } from 'solid-js';
import { createStore } from 'solid-js/store';
export default function createComponentContext() {
    const context = createContext();
    return {
        context,
        createValue: () => {
            const [store, setStore] = createStore({});
            const register = (kind, element) => {
                const resolved = children(() => element);
                createRenderEffect(() => {
                    setStore(kind, resolved());
                    // console.log('resolved', kind, resolved(), untrack(() => children(() => store[kind]))());
                });
                // setStore(kind as any, element as any);
                onCleanup(() => setStore(kind, undefined));
                return undefined;
                // return element;
            };
            const value = {
                register,
                store
            };
            return value;
        }
    };
}
