/*
 * https://github.com/morethanwords/tweb
 * Copyright (C) 2019-2021 Eduard Kuzmenko
 * https://github.com/morethanwords/tweb/blob/master/LICENSE
 */
import {onMount} from 'solid-js';
import classNames from '@helpers/string/classNames';
import styles from '@components/instantView.module.scss';
import {hydrateInlineMath, renderLatexInto} from '@components/instantViewMathNative';

export {hydrateInlineMath, renderLatexInto};

// Block math (`$$…$$`) — a Solid component used directly in the IV block renderer.
export function Latex(props) {
    let ref;
    onMount(() => renderLatexInto(ref, props.source, props.isBlock));
    return <span ref={ref} class={classNames(styles.Latex, props.isBlock && styles.LatexBlock)}/>;
}
