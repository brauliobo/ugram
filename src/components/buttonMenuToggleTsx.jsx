import { splitProps } from 'solid-js';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import { attachClassName } from '@helpers/solid/classname';
export const ButtonMenuToggleTsx = (props) => {
    const [, rest] = splitProps(props, ['class']);
    const res = ButtonMenuToggle(rest);
    attachClassName(res, () => props.class);
    return res;
};
