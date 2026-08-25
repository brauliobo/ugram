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
import classNames from '@helpers/string/classNames';
import {getMiddleware} from '@helpers/middleware';
import wrapDraftText from '@lib/richTextProcessor/wrapDraftText';
import openComposerAiEditor from './chat/composerAiEditor';
import mountAiEditorButton from './chat/inputState/aiEditorButtonVue';

function getStars(props) {
  return typeof props.stars === 'function' ? props.stars() : props.stars || 0;
}

function renderConfirmContent(props, contentWrapper) {
  contentWrapper.replaceChildren();
  const stars = getStars(props);
  if(!stars) {
    contentWrapper.append(IconTsx({icon: 'logo', class: 'simple-message-input-confirm-icon'}));
    return;
  }
  const inner = document.createElement('span');
  inner.className = 'simple-message-input-confirm-inner';
  inner.append(IconTsx({icon: 'star', class: 'simple-message-input-confirm-inner-star'}));
  inner.append(String(numberThousandSplitterForStars(stars)));
  contentWrapper.append(inner);
}

const InputFieldMessage = (props = {}) => {
  const container = document.createElement('div');
  const inputFieldContainer = document.createElement('div');
  const inputField = new InputFieldAnimated({
    placeholder: props.placeholder ?? 'PreviewSender.CaptionPlaceholder',
    name: props.name ?? 'message',
    withLinebreaks: props.withLinebreaks ?? true,
    maxLength: props.maxLength
  });
  const additionalClass = 'simple-message-input';
  let btnConfirm = props.btnConfirm;
  let aiEditorButton;
  let destroyed = false;
  const aiMiddleware = getMiddleware();

  inputField.input.classList.replace('input-field-input', 'input-message-input');
  inputField.input.classList.add(`${additionalClass}-input`);
  inputField.inputFake.classList.replace('input-field-input', 'input-message-input');
  inputField.inputFake.classList.add(`${additionalClass}-input`);
  inputField.placeholder.classList.add('input-message-placeholder', `${additionalClass}-placeholder`);
  if(props.animationGroup) {
    inputField.input.dataset.animationGroup = props.animationGroup;
  }

  const contentClass = `${additionalClass}-confirm-content`;
  const contentWrapper = document.createElement('div');
  contentWrapper.className = contentClass;
  if(btnConfirm) {
    btnConfirm.classList.add(`${additionalClass}-confirm`);
    btnConfirm.append(contentWrapper);
  }
  else {
    btnConfirm = Button(Object.assign({}, props.btnProps || {}, {
      primaryFilled: true,
      class: classNames(`${additionalClass}-confirm`, props.btnProps?.class),
      noRipple: true,
      children: contentWrapper
    }));
  }
  renderConfirmContent(props, contentWrapper);
  let previousWidth;
  const updateConfirmWidth = () => {
    const last = contentWrapper.lastElementChild;
    if(!last?.offsetWidth || !btnConfirm) {
      return;
    }
    const style = getComputedStyle(btnConfirm);
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const minWidth = parseFloat(style.minWidth) || 0;
    const currentWidth = Math.max(last.offsetWidth + padding, minWidth);
    if(previousWidth !== undefined && previousWidth !== currentWidth && liteMode.isAvailable('animations')) {
      btnConfirm.animate([
        {width: `${previousWidth}px`},
        {width: `${currentWidth}px`}
      ], {
        duration: 200,
        easing: getTransition('standard').easing
      });
    }
    previousWidth = currentWidth;
  };
  queueMicrotask(updateConfirmWidth);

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

  const {button: emojiButton, dispose: disposeEmoji} = createEmojiDropdownButton({
    inputField,
    class: `${additionalClass}-emoji`,
    animationGroup: props.animationGroup,
    customParentElement: getOverlayRoot,
    onEmoticonsDropdown: (dropdown) => {
      dropdown.getElement().style.transformOrigin = '0 100%';
    },
    getOpenPosition: () => {
      const rect = container.getBoundingClientRect();
      const cloned = cloneDOMRect(rect);
      cloned.left = rect.left;
      cloned.top = rect.top - 420 - 8;
      return cloned;
    }
  });

  const applyAiEditorText = (text) => {
    const node = wrapDraftText(text.text, {
      entities: text.entities,
      wrappingForPeerId: props.chatInput.chat.peerId,
      middleware: aiMiddleware.get()
    });
    inputField.setValueSilently(node);
  };
  const destroy = () => {
    if(destroyed) {
      return;
    }
    destroyed = true;
    disposeEmoji?.();
    aiEditorButton?.destroy?.();
    aiMiddleware.destroy();
    inputField.destroy?.();
  };
  if(props.ref) {
    props.ref(inputField);
  }
  inputFieldContainer.className = classNames('input-message-container', `${additionalClass}-inputs`);
  inputFieldContainer.append(inputField.input, inputField.placeholder, inputField.inputFake);
  container.className = `${additionalClass}-container`;
  container.append(emojiButton, inputFieldContainer, btnConfirm);
  if(props.chatInput) {
    const host = document.createElement('span');
    host.className = 'simple-message-input-ai-vue-host';
    aiEditorButton = mountAiEditorButton({
      target: host,
      class: 'simple-message-input-ai-button',
      instance: props.chatInput,
      container: inputFieldContainer,
      canSend: false,
      inputField,
      onApply: applyAiEditorText,
      openComposerAiEditor,
      shouldShowFromHeight: 100
    });
    container.append(host);
  }
  container.destroy = destroy;
  return container;
};

export default InputFieldMessage;
