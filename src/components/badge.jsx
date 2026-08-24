import { Dynamic } from 'solid-js/web';
import classNames from '@helpers/string/classNames';
export default function Badge(props) {
    return (<Dynamic component={props.tag} class={classNames('badge', props.size && `badge-${props.size}`, props.color && `badge-${props.color}`, props.rectangle && 'badge-rectangle', !props.children && 'is-badge-empty', props.class)}>
      {props.children}
    </Dynamic>);
}
