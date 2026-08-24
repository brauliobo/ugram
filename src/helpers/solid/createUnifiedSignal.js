import { createSignal } from 'solid-js';
/**
 * do not use getter in JSX
 */
export default function createUnifiedSignal(...args) {
    const [getter, setter] = createSignal(...args);
    return (...args) => {
        // @ts-ignore
        if (args.length === 0) {
            return getter();
        }
        // @ts-ignore
        return setter(...args);
    };
}
