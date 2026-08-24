import { resolveFirst } from '@solid-primitives/refs';
import { createEffect, onCleanup } from 'solid-js';
import ripple from '@components/ripple';
export const Ripple = (props) => {
    const element = resolveFirst(() => props.children);
    createEffect(() => {
        const { dispose, element: rippleElement } = ripple(element());
        onCleanup(() => {
            dispose();
            rippleElement.remove();
        });
    });
    return props.children;
};
