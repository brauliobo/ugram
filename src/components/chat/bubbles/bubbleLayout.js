import classNames from '@helpers/string/classNames';
import {generateTail} from '@components/chat/utils';
import Icon from '@components/icon';
import filterReplyMarkupRows from '@components/chat/bubbleParts/filterReplyMarkupRows';
import {i18n} from '@lib/langPack';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import rootScope from '@lib/rootScope';
import backend from '@backend';
import {KeyboardButtonKind} from '@backend/model';

function applyStyle(element, style) {
  for(const [property, value] of Object.entries(style || {}))
    element.style.setProperty(property, value);
}

function createVia(via, isActive) {
  const element = document.createElement('span');
  const title = document.createElement('span');
  element.className = 'is-via';
  title.className = 'peer-title';
  element.append(i18n('ViaBot'), ' ', title);
  backend.peers.get(via.toPeerId()).then((peer) => {
    const username = backend.model.peer.activeUsernames(peer)[0] || '';
    if(isActive())
      title.textContent = '@' + username;
  });
  return element;
}

function getPreviewButtonIcon(button) {
  switch(backend.model.keyboard.buttonKind(button)) {
    case KeyboardButtonKind.URL: return 'arrow_next';
    case KeyboardButtonKind.SWITCH_INLINE: return 'forward_filled';
    case KeyboardButtonKind.BUY: return 'card';
  }
}

function createReplyMarkup(rows) {
  const container = document.createElement('div');
  const filteredRows = filterReplyMarkupRows(rows);
  container.className = 'reply-markup';
  filteredRows.forEach((row, rowIndex) => {
    const rowElement = document.createElement('div');
    const isLastRow = rowIndex === filteredRows.length - 1;
    rowElement.className = 'reply-markup-row';
    row.buttons.forEach((button, buttonIndex) => {
      const buttonElement = document.createElement('button');
      const text = document.createElement('span');
      const icon = getPreviewButtonIcon(button);
      buttonElement.type = 'button';
      buttonElement.tabIndex = -1;
      buttonElement.className = classNames(
        'reply-markup-button',
        isLastRow && buttonIndex === 0 && 'is-first',
        isLastRow && buttonIndex === row.buttons.length - 1 && 'is-last'
      );
      if(icon)
        buttonElement.append(Icon(icon, 'reply-markup-button-icon'));
      text.className = 'reply-markup-button-text';
      text.append(wrapRichText(button.text, {noLinks: true, noLinebreaks: true}));
      buttonElement.append(text);
      rowElement.append(buttonElement);
    });
    container.append(rowElement);
  });
  return container;
}

export function createBubbleLayout(props) {
  let active = true;
  const element = document.createElement('div');
  const wrapper = document.createElement('div');
  const content = document.createElement('div');
  const name = document.createElement('div');
  const isFirst = props.group === 'first' || props.group === 'single';
  const isLast = props.group === 'last' || props.group === 'single';

  element.className = classNames(
    'bubble',
    props.tail && 'can-have-tail',
    props.out && 'is-out',
    isFirst && 'is-group-first',
    isLast && 'is-group-last',
    props.via && 'must-have-name',
    props.justMedia && 'just-media',
    props.replyMarkup && 'with-reply-markup',
    props.className
  );
  wrapper.className = 'bubble-content-wrapper';
  content.className = 'bubble-content';
  applyStyle(content, props.contentStyle);
  name.className = props.justMedia ? 'floating-part name-with-reply' :
    classNames('name floating-part', !props.attachment && 'next-is-message');
  name.dir = 'auto';
  if(props.justMedia) {
    const innerName = document.createElement('div');
    innerName.className = 'name';
    if(props.via)
      innerName.append(createVia(props.via, () => active));
    name.append(innerName);
  }
  else if(props.via) {
    name.append(createVia(props.via, () => active));
  }
  content.append(name);
  if(props.attachment)
    content.append(props.attachment);
  if(props.text || props.content) {
    const message = document.createElement('div');
    message.className = classNames('message spoilers-container', props.attachment && 'mt-shorter');
    message.append(props.content ?? wrapRichText(props.text, {entities: props.textEntities}));
    content.append(message);
  }
  if(props.tail)
    content.append(generateTail());
  wrapper.append(content);
  if(props.replyMarkup)
    wrapper.append(createReplyMarkup(props.replyMarkup.rows));
  element.append(wrapper);

  return {
    destroy() {
      active = false;
      element.remove();
    },
    element
  };
}
