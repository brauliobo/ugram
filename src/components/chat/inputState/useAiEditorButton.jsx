import Button from '@components/buttonTsx';
import {OverlayedIcon} from '@components/icon';
import {observeResize} from '@components/resizeObserver';
import track from '@helpers/solid/track';
import classNames from '@helpers/string/classNames';
import {resolveFirst} from '@solid-primitives/refs';
import {createEffect, createMemo, createSignal, onCleanup} from 'solid-js';
import openComposerAiEditor from '../composerAiEditor';
export const defaultShouldShowFromHeight = 72;
export function useAiEditorButton({instance, inputField, onApply, class: className, container, appendTo, canSend, shouldShowFromHeight = () => defaultShouldShowFromHeight, forceHidden = () => false}) {
    const [containerHeight, setContainerHeight] = createSignal(0);
    const canShowButton = createMemo(() => containerHeight() >= shouldShowFromHeight() && !forceHidden());
    createEffect(() => {
        if(!container())
            return;
        const unobserve = observeResize(container(), (entry) => {
            setContainerHeight(entry.contentRect.height);
        });
        onCleanup(() => unobserve());
    });
    createEffect(() => {
        track(canShowButton); // appendTo might not be reactive
        if(!appendTo() || !inputField() || !canShowButton())
            return;
        createAiEditorButton({instance, appendTo: appendTo(), inputField: inputField(), onApply, class: className, canSend});
    });
}
const createAiEditorButton = ({instance, inputField, appendTo, onApply, class: className, canSend}) => {
    const icon = OverlayedIcon([
        'ai_letters',
        {icon: 'ai_star1', className: 'chat-input-ai-editor-button__star-1'},
        {icon: 'ai_star2', className: 'chat-input-ai-editor-button__star-2'}
    ], 'chat-input-ai-editor-button__icon');
    const button = Button({
        class: classNames('chat-input-ai-editor-button', className, 'btn-icon'),
        children: icon,
        onClick: () => openComposerAiEditor({instance, inputField, onApply, canSend})
    });
    const child = resolveFirst(() => button);
    const element = child();
    appendTo.append(element);
    onCleanup(() => {
        element.remove();
    });
};
