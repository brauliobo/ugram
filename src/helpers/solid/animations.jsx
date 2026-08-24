import { Show } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { AnimationList } from '@helpers/solid/animationList';
import { getTransition } from '@config/transitions';
import classNames from '@helpers/string/classNames';
export const growKeyframes = (property, size) => {
    return [
        { [property]: 0, opacity: 0 },
        // {width: clientWidth / 2 + 'px', opacity: .25},
        { [property]: size + 'px', opacity: 1 }
    ];
};
const ANIMATIONS = {
    'cross-fade': [{ opacity: 0 }, { opacity: 1 }],
    'grow-width': (element) => growKeyframes('width', element.clientWidth),
    'grow-height': (element) => growKeyframes('height', element.clientHeight)
};
export function SimpleAnimation(props) {
    return (<AnimationList animationOptions={{ duration: 200, easing: getTransition('standard').easing }} keyframes={props.keyframes} mode={props.mode || 'replacement'} itemClass={classNames(!props.noItemClass && 'animated-item', props.itemClass)} appear={props.appear}>
      {props.children}
    </AnimationList>);
}
// const MAP = {
//   'cross-fade': ReplacementAnimation
// };
export default function Animated(props) {
    return (<Dynamic component={SimpleAnimation} keyframes={ANIMATIONS[props.type]} mode={props.mode} appear={props.appear} noItemClass={props.noItemClass} itemClass={props.itemClass}>
      {props.children}
    </Dynamic>);
}
// `overflow: hidden` makes the wrapper a block formatting context so any
// negative margins on the child are contained — `wrapper.clientHeight` then
// equals the full layout space, which is what `grow-height` animates from
// `0` to.
export function GrowHeightReveal(props) {
    var _a;
    return (<Animated type="grow-height" noItemClass mode="add-remove" appear={(_a = props.appear) !== null && _a !== void 0 ? _a : true}>
      <Show when={props.when}>
        <div class={props.class} style={{ overflow: 'hidden' }}>
          {props.children}
        </div>
      </Show>
    </Animated>);
}
