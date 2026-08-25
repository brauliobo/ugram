import {onCleanup} from 'solid-js';
import classNames from '@helpers/string/classNames';
import styles from '@components/confetti.module.scss';
import {createConfettiController} from '@components/confettiController';
export function ConfettiContainer(props) {
    let canvas;
    let controller;
    const setContainerRef = (el) => {
        props.ref({
            canvas: el,
            create: options => controller.create(options)
        });
    };
    const setCanvasRef = (el) => {
        canvas = el;
        controller = createConfettiController({
            canvas,
            getBounds: () => canvas.parentElement.getBoundingClientRect(),
            onEnd: props.onEnd
        });
    };
    onCleanup(() => controller.dispose());
    return (<div ref={setContainerRef} class={classNames(styles.container, props.class)}>
      <canvas ref={setCanvasRef} class={styles.canvas}/>
    </div>);
}
