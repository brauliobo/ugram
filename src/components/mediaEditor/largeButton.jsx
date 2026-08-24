import { onMount } from 'solid-js';
import ripple from '@components/ripple';
export default function LargeButton(props) {
    let element;
    onMount(() => {
        ripple(element);
    });
    return (<div {...props} ref={element} class="media-editor__large-button" classList={{
            'media-editor__large-button--active': props.active,
            'media-editor__large-button--disabled': props.disabled,
            [props.class]: !!props.class
        }}/>);
}
