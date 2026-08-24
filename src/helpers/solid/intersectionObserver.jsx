import { resolveFirst } from '@solid-primitives/refs';
import { createEffect, onCleanup } from 'solid-js';
export function IntersectionObserverTsx(props) {
    const childrenEl = resolveFirst(() => props.children);
    const observer = new IntersectionObserver((entries) => {
        var _a, _b;
        if (entries[0].isIntersecting) {
            (_a = props.onEnter) === null || _a === void 0 ? void 0 : _a.call(props);
        }
        else {
            (_b = props.onLeave) === null || _b === void 0 ? void 0 : _b.call(props);
        }
    });
    createEffect(() => {
        const child = childrenEl();
        observer.observe(child);
        onCleanup(() => observer.unobserve(child));
    });
    return <>{props.children}</>;
}
