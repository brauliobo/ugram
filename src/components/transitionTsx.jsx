import { createEffect, For, on, onMount, splitProps } from 'solid-js';
import TransitionSlider from '@components/transition';
import classNames from '@helpers/string/classNames';
export function TransitionSliderTsx(props) {
    const [, rest] = splitProps(props, ['children', 'currentPage', 'class', 'tabClass']);
    let ref;
    onMount(() => {
        const transitionTo = TransitionSlider(Object.assign(Object.assign({}, rest), { content: ref }));
        createEffect(on(() => props.currentPage, (currentPage) => transitionTo(currentPage)));
    });
    return (<div class={classNames('tabs-container', props.class)} ref={ref}>
      <For each={props.children}>
        {(child) => (<div class={classNames('tabs-tab', props.tabClass)}>
            {child}
          </div>)}
      </For>
    </div>);
}
