import { createEffect, onCleanup, onMount } from 'solid-js';
import { createChatThemesPickerController } from '@/vue/chat/chatThemesPickerController';
/**
 * Solid compatibility boundary for JSX callers that still use the shared picker
 * (currently the My QR popup and other legacy JSX callers).
 *
 * The picker renderer and theme-preview lifecycle live in the framework-neutral
 * controller; this wrapper only adapts Solid signals to that controller.
 */
export default function ChatThemesPicker(props) {
    var _a;
    let host;
    const controller = createChatThemesPickerController({
        selectedId: props.selectedId(),
        baseTheme: (_a = props.baseTheme) === null || _a === void 0 ? void 0 : _a.call(props),
        recenterOnBaseChange: props.recenterOnBaseChange,
        onSelect: props.onSelect
    });
    createEffect(() => {
        var _a;
        controller.setSelectedId(props.selectedId());
        controller.setBaseTheme((_a = props.baseTheme) === null || _a === void 0 ? void 0 : _a.call(props));
    });
    onMount(() => controller.mount(host));
    onCleanup(() => controller.dispose());
    return (<div class={props.class} ref={(element) => {
            host = element;
            if (typeof props.ref === 'function')
                props.ref(element);
        }}/>);
}
