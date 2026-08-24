import styles from '@components/staticRadio.module.scss';
import classNames from '@helpers/string/classNames';
import { splitProps } from 'solid-js';
const StaticRadio = (inProps) => {
    const [props, spanProps] = splitProps(inProps, ['checked', 'floating', 'class', 'classList']);
    return <span class={classNames(styles.Radio, props.class)} classList={Object.assign({ [styles.checked]: props.checked, [styles.floating]: props.floating, 'offset-left': props.floating }, props.classList)} {...spanProps}/>;
};
export default StaticRadio;
