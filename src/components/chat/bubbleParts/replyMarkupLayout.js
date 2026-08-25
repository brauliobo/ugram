import wrapKeyboardButton from '@components/wrappers/keyboardButton';
import classNames from '@helpers/string/classNames';
import Icon from '@components/icon';
import ripple from '@components/ripple';
import filterReplyMarkupRows from '@components/chat/bubbleParts/filterReplyMarkupRows';
import {appendNativeContent} from '@components/chat/bubbleParts/nativeDom';

function updateCorners(element) {
  const rows = Array.from(element.children);
  rows.forEach((row, rowIndex) => {
    const buttons = Array.from(row.children);
    buttons.forEach((button, buttonIndex) => {
      const isLastRow = rowIndex === rows.length - 1;
      button.classList.toggle('is-first', isLastRow && buttonIndex === 0);
      button.classList.toggle('is-last', isLastRow && buttonIndex === buttons.length - 1);
    });
  });
}

function ReplyMarkupLayout(props = {}) {
  const element = document.createElement('div');
  element.className = 'reply-markup';
  appendNativeContent(element, props.children);
  updateCorners(element);
  return element;
}

ReplyMarkupLayout.Row = (props = {}) => {
  const element = document.createElement('div');
  element.className = classNames('reply-markup-row', props.class);
  appendNativeContent(element, props.children);
  return element;
};

ReplyMarkupLayout.Button = (props = {}) => {
  const element = document.createElement(props.as || 'button');
  const text = document.createElement('span');
  const rippleController = ripple(element, undefined, 'no');
  element.className = classNames('reply-markup-button', props.class);
  if(element instanceof HTMLButtonElement)
    element.type = 'button';
  if(rippleController)
    element.append(rippleController.element);
  if(props.icon)
    element.append(Icon(props.icon, 'reply-markup-button-icon'));
  text.className = classNames('reply-markup-button-text', props.textClass);
  appendNativeContent(text, props.children);
  element.append(text);
  if(props.onClick)
    element.addEventListener('click', props.onClick);
  props.ref?.(element);
  element.dispose = () => {
    if(props.onClick)
      element.removeEventListener('click', props.onClick);
    rippleController?.dispose();
  };
  return element;
};

ReplyMarkupLayout.Inline = (props) => createInlineReplyMarkup(props);

export default ReplyMarkupLayout;

export function createInlineReplyMarkup(options) {
  const rows = filterReplyMarkupRows(options.rows).map((row) => ReplyMarkupLayout.Row({
    children: row.buttons.map((button) => wrapKeyboardButton({
      button,
      chat: options.chat,
      message: options.message,
      wrapOptions: options.wrapOptions
    }))
  }));
  const element = ReplyMarkupLayout({children: rows});
  options.wrapOptions.middleware.onDestroy(() => {
    element.querySelectorAll('.reply-markup-button').forEach((button) => button.dispose?.());
    element.remove();
  });
  return element;
}
