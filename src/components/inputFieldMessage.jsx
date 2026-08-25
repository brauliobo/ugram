import Button from '@components/buttonTsx';
import createEmojiDropdownButton from '@components/emojiDropdownButton';
import {IconTsx} from '@components/iconTsx';
import InputFieldAnimated from '@components/inputFieldAnimated';
import {getTransition} from '@config/transitions';
import cloneDOMRect from '@helpers/dom/cloneDOMRect';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import liteMode from '@helpers/liteMode';
import {getOverlayRoot} from '@helpers/appWindow';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import throttle from '@helpers/schedulers/throttle';
import Animated from '@helpers/solid/animations';
import createMiddleware from '@helpers/solid/createMiddleware';
import classNames from '@helpers/string/classNames';
import wrapDraftText from '@lib/richTextProcessor/wrapDraftText';
import {createEffect, createSignal, onCleanup, Show, untrack} from 'solid-js';
import {Portal} from 'solid-js/web';
import openComposerAiEditor from './chat/composerAiEditor';
import mountAiEditorButton from './chat/inputState/aiEditorButtonVue';
const InputFieldMessage = (props) => {
    var _a, _b, _c, _d;
    const [container, setContainer] = createSignal();
    const [inputFieldContainer, setInputFieldContainer] = createSignal();
    const inputField = new InputFieldAnimated({
        placeholder: (_a = props.placeholder) !== null && _a !== void 0 ? _a : 'PreviewSender.CaptionPlaceholder',
        name: (_b = props.name) !== null && _b !== void 0 ? _b : 'message',
        withLinebreaks: (_c = props.withLinebreaks) !== null && _c !== void 0 ? _c : true,
        maxLength: props.maxLength
    });
    const additionalClass = 'simple-message-input';
    let btnConfirm = untrack(() => props.btnConfirm);
    {
        const _additionalClass = additionalClass + '-confirm';
        const contentClass = _additionalClass + '-content';
        let contentWrapper;
        const inner = () => {
            var _a, _b, _c, _d;
            return (<Animated type="cross-fade" itemClass={contentClass + '-item'} noItemClass>
        <Show when={(_b = (_a = props.stars) === null || _a === void 0 ? void 0 : _a.call(props)) !== null && _b !== void 0 ? _b : 0} fallback={<IconTsx icon="logo" class={_additionalClass + '-icon'}/>}>
          <span class={_additionalClass + '-inner'}>
            <IconTsx icon="star" class={_additionalClass + '-inner-star'}/>
            {numberThousandSplitterForStars((_d = (_c = props.stars) === null || _c === void 0 ? void 0 : _c.call(props)) !== null && _d !== void 0 ? _d : 0) + ''}
          </span>
        </Show>
      </Animated>);
        };
        if(btnConfirm) {
            btnConfirm.classList.add(_additionalClass);
            <Portal mount={btnConfirm} ref={(el) => {
                    contentWrapper = el;
                    el.classList.add(contentClass);
                }}>
        {inner()}
      </Portal>;
        }
        else {
            <Button {...(props.btnProps || {})} ref={(ref) => {
                    var _a;
                    btnConfirm = ref;
                    ((_a = props.btnProps) === null || _a === void 0 ? void 0 : _a.ref)(ref);
                }} primaryFilled class={classNames(_additionalClass, props.btnProps.class)} noRipple>
        <div ref={contentWrapper} class={contentClass}>
          {inner()}
        </div>
      </Button>;
        }
        let prevWidth;
        createEffect(() => {
            var _a;
            (_a = props.stars) === null || _a === void 0 ? void 0 : _a.call(props);
            queueMicrotask(() => {
                const last = contentWrapper === null || contentWrapper === void 0 ? void 0 : contentWrapper.lastElementChild;
                if(!(last === null || last === void 0 ? void 0 : last.offsetWidth))
                    return;
                const style = getComputedStyle(btnConfirm);
                const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
                const minWidth = parseFloat(style.minWidth) || 0;
                const currentWidth = Math.max(last.offsetWidth + padding, minWidth);
                if(prevWidth !== undefined && prevWidth !== currentWidth && liteMode.isAvailable('animations')) {
                    btnConfirm.animate([
                        {width: prevWidth + 'px'},
                        {width: currentWidth + 'px'}
                    ], {
                        duration: 200,
                        easing: getTransition('standard').easing
                    });
                }
                prevWidth = currentWidth;
            });
        });
    }
    if(props.animationGroup) {
        inputField.input.dataset.animationGroup = props.animationGroup;
    }
    [inputField.input, inputField.inputFake].forEach((input) => {
        input.classList.replace('input-field-input', 'input-message-input');
        input.classList.add(additionalClass + '-input');
    });
    inputField.placeholder.classList.add('input-message-placeholder', additionalClass + '-placeholder');
    if(props.listenerSetter) {
        if(props.onScroll) {
            props.listenerSetter.add(inputField.input)('scroll', props.onScroll);
        }
        if(props.onInput) {
            props.listenerSetter.add(inputField.input)('input', throttle(() => {
                const {value} = getRichValueWithCaret(inputField.input);
                const trimmed = value.trim();
                props.onInput(!!trimmed, trimmed ? value.length : 0);
            }, 120, true));
        }
    }
    if(props.draft !== undefined) {
        inputField.setValueSilently(props.draft);
    }
    let emoticonsDropdown;
    let aiEditorButton;
    const {button: emojiButton, dispose} = createEmojiDropdownButton({
        inputField,
        class: additionalClass + '-emoji',
        animationGroup: props.animationGroup,
        customParentElement: getOverlayRoot,
        onEmoticonsDropdown: (dropdown) => {
            emoticonsDropdown = dropdown;
            emoticonsDropdown.getElement().style.transformOrigin = '0 100%';
        },
        getOpenPosition: () => {
            if(!container())
                return {top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0};
            const rect = container().getBoundingClientRect();
            const cloned = cloneDOMRect(rect);
            cloned.left = rect.left;
            cloned.top = rect.top - 420 - 8;
            return cloned;
        }
    });
    onCleanup(dispose);
    onCleanup(() => aiEditorButton === null || aiEditorButton === void 0 ? void 0 : aiEditorButton.destroy());
    (_d = props.ref) === null || _d === void 0 ? void 0 : _d.call(props, inputField);
    const applyAiEditorText = (text) => {
        const node = wrapDraftText(text.text, {
            entities: text.entities,
            wrappingForPeerId: props.chatInput.chat.peerId,
            middleware: createMiddleware().get()
        });
        inputField.setValueSilently(node);
    };
    return (<div ref={setContainer} class={additionalClass + '-container'}>
      {emojiButton}
      <div ref={setInputFieldContainer} class={classNames('input-message-container', additionalClass + '-inputs')}>
        {inputField.input}
        {inputField.placeholder}
        {inputField.inputFake}
      </div>
      {btnConfirm}
      {props.chatInput && <span ref={(target) => {
                aiEditorButton = mountAiEditorButton({
                    target,
                    class: 'simple-message-input-ai-button',
                    instance: props.chatInput,
                    container: inputFieldContainer(),
                    canSend: false,
                    inputField,
                    onApply: applyAiEditorText,
                    openComposerAiEditor,
                    shouldShowFromHeight: 100
                });
            }} class='simple-message-input-ai-vue-host'/>}
    </div>);
};
export default InputFieldMessage;
