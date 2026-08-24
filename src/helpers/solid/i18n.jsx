import { createEffect, on } from 'solid-js';
import I18n from '@lib/langPack';
import { attachClassName } from '@helpers/solid/classname';
import { resolveElements } from '@solid-primitives/refs';
export function I18nTsx(props) {
    const argsEls = resolveElements(() => props.args, it => it instanceof Node || typeof it === 'string');
    const args = () => argsEls.toArray();
    const el = new I18n.IntlElement({
        key: props.key,
        args: args()
    });
    attachClassName(el.element, () => props.class);
    createEffect(on(() => [props.key, args()], ([key, args], _prev) => {
        el.update({ key, args });
    }, { defer: true }));
    return el.element;
}
