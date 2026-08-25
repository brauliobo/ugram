import Icon from '@components/icon';
import ripple from '@components/ripple';
import {getDirection} from '@helpers/dom/setInnerHTML';
import classNames from '@helpers/string/classNames';

const className = 'webpage';

function appendContent(container, content) {
  if(content === undefined || content === null || content === false) return;
  if(Array.isArray(content)) {
    content.forEach(value => appendContent(container, value));
    return;
  }
  container.append(content);
}

function replaceContent(container, content) {
  container.replaceChildren();
  appendContent(container, content);
}

function createFooter(props) {
  if(!props?.content) return;
  const element = document.createElement('div');
  element.dir = getDirection();
  element.className = classNames(
    `${className}-footer`,
    props.link && 'is-link',
    props.text && 'is-text',
    !props.text && 'is-button'
  );
  appendContent(element, props.content);
  if(props.link) element.append(Icon('arrow_next', `${className}-footer-icon`));
  props.ref?.(element);
  return element;
}

function createName(props) {
  if(!props?.content) return;
  const element = document.createElement('div');
  element.dir = getDirection();
  element.classList.add(`${className}-name`);
  const strong = document.createElement('strong');
  appendContent(strong, props.content);
  element.append(strong);
  if(props.tip) {
    const tip = document.createElement('span');
    tip.classList.add(`${className}-name-tip`);
    appendContent(tip, props.tip.content);
    tip.addEventListener('click', props.tip.onClick);
    element.append(tip);
  }
  return element;
}

function createTitle(content) {
  if(!content) return;
  const element = document.createElement('div');
  element.dir = getDirection();
  element.classList.add(`${className}-title`);
  const strong = document.createElement('strong');
  appendContent(strong, content);
  element.append(strong);
  return element;
}

function createText(content) {
  const element = document.createElement('div');
  element.dir = getDirection();
  element.classList.add(`${className}-text`);
  appendContent(element, content);
  return element;
}

function createMedia(props) {
  if(!props) return;
  const previewClass = `${className}-preview`;
  const withDocument = props.hasDocument && `${previewClass}-with-document`;
  let preview = props.content;
  if(preview) {
    preview.classList.add(...[previewClass, withDocument].filter(Boolean));
  } else {
    preview = document.createElement('div');
    preview.className = classNames(previewClass, withDocument);
    props.ref?.(preview);
  }
  const resizer = document.createElement('div');
  resizer.classList.add(`${className}-preview-resizer`);
  resizer.append(preview);
  return resizer;
}

export default function WebPageBox(props) {
  const footer = createFooter(props.footer);
  const name = createName(props.name);
  const title = createTitle(props.title);
  const media = createMedia(props.media);
  const content = document.createElement('div');
  content.className = classNames(
    `${className}-content`,
    props.media?.hasDocument && 'has-document',
    props.minContent && 'min-content'
  );
  if(props.media?.position === 'top') appendContent(content, media);
  appendContent(content, name);
  appendContent(content, title);

  let text;
  const setText = value => {
    if(!text) {
      text = createText(value);
      title?.after(text);
      if(!title) name?.after(text);
      if(!title && !name) content.append(text);
      return;
    }
    replaceContent(text, value);
  };
  if(props.text) setText(props.text);
  if(props.textController) {
    setText(props.renderText(props.textController()));
    const unsubscribe = props.textController.subscribe(value => setText(props.renderText(value)));
    props.middleware?.onDestroy(unsubscribe);
  }

  if(props.media?.position === 'bottom') appendContent(content, media);
  appendContent(content, footer);
  const quote = document.createElement('div');
  quote.classList.add(`${className}-quote`, 'quote-like-border');
  quote.append(content);
  const element = document.createElement(props.clickable ? 'a' : 'div');
  element.className = classNames(
    className,
    'quote-like',
    props.clickable && 'quote-like-hoverable',
    props.media?.photoSize && `has-${props.media.photoSize}-photo`
  );
  element.append(quote);
  props.ref?.(element);
  if(props.clickable) {
    const rippleController = ripple(element);
    props.middleware?.onDestroy(() => rippleController?.dispose());
  }
  return element;
}
