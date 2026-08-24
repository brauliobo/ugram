import { StaticCheckbox } from '@components/staticCheckbox';
import { splitProps } from 'solid-js';
import styles from './inMessageCheckbox.module.scss';
export const InMessageCheckbox = (inProps) => {
    const [props, restProps] = splitProps(inProps, ['isOutgoing', 'classList', 'class']);
    return (<StaticCheckbox class={props.class} classList={Object.assign({ [styles.isOutgoing]: props.isOutgoing }, props.classList)} {...restProps}/>);
};
