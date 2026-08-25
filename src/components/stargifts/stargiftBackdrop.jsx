import {createEffect, createSignal, on} from 'solid-js';
import {getMiddleware} from '@helpers/middleware';
import {
    applyStarGiftBackdropStyle,
    renderStarGiftBackdropCanvas
} from '@components/stargifts/stargiftBackdropNative';
import styles from '@components/stargifts/stargiftBackdrop.module.scss';
import classNames from '@helpers/string/classNames';
import {Transition} from '@vendor/solid-transition-group';
export function StarGiftBackdrop(props) {
    const middlewareHelper = getMiddleware();
    const [patternCanvas, setPatternCanvas] = createSignal();
    function render() {
        const middleware = middlewareHelper.get();
        const currentEmoji = props.patternEmoji;
        renderStarGiftBackdropCanvas({
            backdrop: props.backdrop,
            canvasClass: props.canvasClass,
            middleware,
            patternEmoji: props.patternEmoji,
            small: props.small
        }).then((canvas) => {
            if(!canvas)
                return;
            if(currentEmoji !== props.patternEmoji)
                return;
            setPatternCanvas(canvas);
        });
    }
    createEffect(on(() => [props.patternEmoji, props.backdrop], () => {
        render();
    }));
    let element;
    createEffect(on(() => props.backdrop, backdrop => applyStarGiftBackdropStyle(element, backdrop)));
    return (<div ref={element} class={classNames(styles.wrap, props.class)}>
      <Transition>
        {patternCanvas()}
      </Transition>
      <div class={classNames(styles.halo, props.small && styles.haloSmall)}/>
    </div>);
}
