import { defaultShouldShowFromHeight, useAiEditorButton } from './useAiEditorButton';
export const AiEditorButton = (props) => {
    useAiEditorButton({
        instance: props.instance,
        class: props.class,
        container: () => props.container,
        appendTo: () => props.appendTo,
        canSend: props.canSend,
        onApply: props.onApply,
        inputField: () => props.inputField,
        shouldShowFromHeight: () => { var _a; return (_a = props.shouldShowFromHeight) !== null && _a !== void 0 ? _a : defaultShouldShowFromHeight; }
    });
    return null;
};
