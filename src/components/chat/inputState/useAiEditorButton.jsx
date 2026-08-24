var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import Button from '@components/buttonTsx';
import { OverlayedIcon } from '@components/icon';
import { observeResize } from '@components/resizeObserver';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import track from '@helpers/solid/track';
import classNames from '@helpers/string/classNames';
import trimRichText from '@lib/richTextProcessor/trimRichText';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { resolveFirst } from '@solid-primitives/refs';
import { createEffect, createMemo, createSignal, onCleanup } from 'solid-js';
import { ChatType } from '../chatType';
import namedPromises from '@helpers/namedPromises';
export const defaultShouldShowFromHeight = 72;
export function useAiEditorButton({ instance, inputField, onApply, class: className, container, appendTo, canSend, shouldShowFromHeight = () => defaultShouldShowFromHeight, forceHidden = () => false }) {
    const [containerHeight, setContainerHeight] = createSignal(0);
    const canShowButton = createMemo(() => containerHeight() >= shouldShowFromHeight() && !forceHidden());
    createEffect(() => {
        if (!container())
            return;
        const unobserve = observeResize(container(), (entry) => {
            setContainerHeight(entry.contentRect.height);
        });
        onCleanup(() => unobserve());
    });
    createEffect(() => {
        track(canShowButton); // appendTo might not be reactive
        if (!appendTo() || !inputField() || !canShowButton())
            return;
        createAiEditorButton({ instance, appendTo: appendTo(), inputField: inputField(), onApply, class: className, canSend });
    });
}
const createAiEditorButton = ({ instance, inputField, appendTo, onApply, class: className, canSend }) => {
    const { HotReloadGuard, rootScope } = useHotReloadGuard();
    const icon = OverlayedIcon([
        'ai_letters',
        { icon: 'ai_star1', className: 'chat-input-ai-editor-button__star-1' },
        { icon: 'ai_star2', className: 'chat-input-ai-editor-button__star-2' }
    ], 'chat-input-ai-editor-button__icon');
    const getInitialTones = () => __awaiter(void 0, void 0, void 0, function* () {
        const ackedTones = yield rootScope.managers.acknowledged.aiTonesManager.getTones();
        return ackedTones.cached ? ackedTones.result : undefined;
    });
    const button = Button({
        class: classNames('chat-input-ai-editor-button', className, 'btn-icon'),
        children: icon,
        onClick: () => __awaiter(void 0, void 0, void 0, function* () {
            const { value, entities } = getRichValueWithCaret(inputField.input, true, false);
            const wasEphemeral = instance.isEphemeralComposerMode();
            const { module: { openAiEditorPopup }, initialTones } = yield namedPromises({
                module: import('@components/popups/aiEditorPopup'),
                initialTones: getInitialTones()
            });
            openAiEditorPopup({
                peerId: instance.chat.peerId,
                text: Object.assign({ _: 'textWithEntities' }, trimRichText(value, entities)),
                onApply,
                canSendWhenOnline: instance.canSendWhenOnline,
                isScheduled: instance.chat.type === ChatType.Scheduled,
                onSend: !wasEphemeral &&
                    !instance.chat.starsAmount &&
                    !instance.editMsgId &&
                    canSend ? (text, options) => __awaiter(void 0, void 0, void 0, function* () {
                    const sendingParams = Object.assign(Object.assign({}, instance.chat.getMessageSendingParams()), { 
                        // The AI editor manages its own send options, so override these fields
                        // outright instead of merging — otherwise the composer's pending
                        // silent/schedule/effect state (e.g. from a draft) leaks into the send
                        silent: options === null || options === void 0 ? void 0 : options.silent, scheduleDate: options === null || options === void 0 ? void 0 : options.scheduleDate, scheduleRepeatPeriod: options === null || options === void 0 ? void 0 : options.scheduleRepeatPeriod, effect: options === null || options === void 0 ? void 0 : options.effect });
                    const result = yield instance.Class.sendMessageWithForward({
                        text,
                        slowModeParams: instance.getDefaultParamsForSlowModeTooltip(),
                        chatType: instance.chat.type,
                        paidMessageInterceptor: instance.paidMessageInterceptor,
                        sendingParams,
                        ephemeral: !!sendingParams.ephemeral
                    });
                    if (result)
                        instance.setInputValue('');
                }) : undefined,
                initialTones
            }, HotReloadGuard);
        })
    });
    const child = resolveFirst(() => button);
    const element = child();
    appendTo.append(element);
    onCleanup(() => {
        element.remove();
    });
};
