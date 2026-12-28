import ButtonIcon from '@components/buttonIcon';
import ripple from '@components/ripple';

const BASE = 'pinned-container';

function appendValue(parent, value) {
  if(value === undefined || value === null || value === false) return;
  if(Array.isArray(value)) {
    value.forEach((child) => appendValue(parent, child));
    return;
  }
  if(typeof value === 'function') {
    appendValue(parent, value());
    return;
  }
  parent.append(value instanceof Node ? value : document.createTextNode(String(value)));
}

function classNames(...values) {
  return values.filter(Boolean).join(' ');
}

function modifierClass(modifier, suffix) {
  return `pinned-${modifier}-${suffix}`;
}

function getModifier(props) {
  return props.modifier || props.__modifier || '';
}

function createWrapper(props, suffix, onClick) {
  const modifier = getModifier(props);
  const element = document.createElement('div');
  element.className = classNames(`${BASE}-${suffix}`, modifierClass(modifier, suffix), props.class);
  appendValue(element, props.children);
  if(onClick) element.addEventListener('click', onClick);
  return element;
}

function createPlate(props) {
  const element = document.createElement('div');
  const modifier = getModifier(props);
  element.className = classNames(BASE, `pinned-${modifier}`, props.hidden && 'hide', props.class);
  appendValue(element, props.children);
  return element;
}

function createCloseButton(props) {
  const modifier = getModifier(props);
  const button = ButtonIcon(classNames('close', `${BASE}-close`, modifierClass(modifier, 'close')), {noRipple: true});
  button.type = 'button';
  button.setAttribute('aria-label', 'Close');
  if(props.onClick) button.addEventListener('click', props.onClick);
  return button;
}

function createActionButton(props) {
  const modifier = getModifier(props);
  const element = document.createElement(props.as === 'a' ? 'a' : 'button');
  if(element instanceof HTMLButtonElement) element.type = 'button';
  element.className = classNames(`${BASE}-action-button`, modifierClass(modifier, 'action-button'), 'text-overflow-no-wrap', props.leaving && 'is-leaving', props.class);
  appendValue(element, props.children);
  if(props.onClick) element.addEventListener('click', props.onClick);
  return element;
}

function createPrimaryButton(props) {
  const modifier = getModifier(props);
  const element = document.createElement('button');
  element.type = 'button';
  element.className = classNames('btn-primary', 'btn-transparent', `${BASE}-primary-button`, modifierClass(modifier, 'primary-button'), props.class);
  appendValue(element, props.children);
  if(props.onClick) element.addEventListener('click', props.onClick);
  ripple(element);
  return element;
}

export default function TopbarPlate(props) {
  return createPlate(props);
}

TopbarPlate.Body = (props) => createWrapper(props, 'wrapper', props.onClick);
TopbarPlate.Content = (props) => createWrapper(props, 'content', props.ripple ? undefined : undefined);
TopbarPlate.Title = (props) => createWrapper(props, 'title');
TopbarPlate.Subtitle = (props) => createWrapper(props, 'subtitle');
TopbarPlate.CloseButton = createCloseButton;
TopbarPlate.ActionButton = createActionButton;
TopbarPlate.PrimaryButton = createPrimaryButton;

export function createTopbarPlate(options) {
  let hidden = options.initiallyHidden ?? true;
  const host = document.createElement('div');
  const container = createPlate({modifier: options.modifier, hidden, class: options.class});
  if(options.height) container.style.setProperty('--pinned-container-height', `${options.height}px`);
  host.append(container);

  const setHidden = (next) => {
    if(hidden === next) return;
    hidden = next;
    container.classList.toggle('hide', hidden);
    options.onVisibilityChange?.(!hidden);
  };
  const rendered = typeof options.render === 'function'
    ? options.render({hidden: () => hidden, setHidden})
    : undefined;
  if(rendered) container.append(rendered);

  return {
    container,
    height: options.height,
    hidden: () => hidden,
    setHidden,
    isVisible: () => !hidden,
    destroy() {
      container.replaceChildren();
      host.remove();
    }
  };
}

export const createNativeTopbarPlate = createTopbarPlate;
export const createNativeTopbarPlateBody = (props) => TopbarPlate.Body(props);
export const createNativeTopbarCloseButton = (props) => TopbarPlate.CloseButton(props);
export const createNativeTopbarActionButton = (props) => TopbarPlate.ActionButton(props);
