import { createRenderEffect, createSignal, onCleanup, splitProps } from 'solid-js';
import ripple from '@components/ripple';
import classNames from '@helpers/string/classNames';
import Passthrough from '@helpers/solid/passthrough';
ripple; // keep
export default function RippleElement(props) {
    var _a;
    const [local, rest] = splitProps(props, ['noRipple', 'rippleSquare', 'component', 'children', 'class', 'classList']);
    const [rippleElement, setRippleElement] = createSignal();
    const el = document.createElement(local.component || 'div');
    createRenderEffect(() => {
        if (!local.noRipple) {
            const ret = ripple(el, undefined, 'no');
            setRippleElement(ret.element);
            onCleanup(() => {
                ret.dispose();
                setRippleElement();
            });
        }
    });
    (_a = props.ref) === null || _a === void 0 ? void 0 : _a.call(props, el);
    return (<Passthrough element={el} {...rest} class={classNames(local.class, !local.noRipple && 'rp', !local.noRipple && local.rippleSquare && 'rp-square', ...Object.entries(local.classList || {}).map(([key, value]) => value ? key : undefined))}>
      {rippleElement()}
      {local.children}
    </Passthrough>);
}
