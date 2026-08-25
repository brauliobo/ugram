import classNames from '@helpers/string/classNames';
import {IconTsx} from '@components/iconTsx';
import RippleElement from '@components/rippleElement';
import {appendContent, setElementProps} from '@helpers/dom/appendContent';

let activeContext;

function register(slot, content) {
  if(activeContext) {
    activeContext.slots[slot] = content;
  }
  return null;
}

function renderRowPart(className, content) {
  if(content === undefined || content === null || content === false) {
    return null;
  }
  const element = document.createElement('div');
  element.className = classNames('row-' + className, activeContext?.noWrap && 'no-wrap');
  element.dir = 'auto';
  appendContent(element, content);
  return element;
}

function rowPair(className, left, right, rightClass, rightSecondary) {
  const leftPart = renderRowPart(className, left);
  if(right === undefined || right === null || right === false) {
    return leftPart;
  }
  const row = document.createElement('div');
  row.className = classNames('row-row', `row-${className}-row`);
  row.append(leftPart);
  const rightPart = renderRowPart(classNames(className, rightClass, `row-${className}-right${rightSecondary ? ' row-' + className + '-right-secondary' : ''}`), right);
  row.append(rightPart);
  return row;
}

const Row = (props = {}) => {
  const slots = {};
  const context = {noWrap: props.noWrap, slots};
  const isCheckbox = !!(slots.checkboxField || slots.checkboxFieldToggle || slots.radioField || props.checkboxField || props.radioField);
  const isClickable = !!(props.clickable || isCheckbox || props.contextMenu);
  const element = RippleElement({
    component: props.as === 'a' ? 'a' : (props.as === 'label' || isCheckbox ? 'label' : 'div'),
    role: props.role,
    tabIndex: props.tabIndex,
    'aria-checked': props['aria-checked'],
    'aria-disabled': props['aria-disabled'],
    class: classNames('row', !props.subtitle && 'no-subtitle', props.noWrap && 'no-wrap', props.icon && 'row-with-icon', (props.havePadding || props.icon || props.checkboxField || props.radioField || props.media) && 'row-with-padding', isClickable && `row-clickable hover-${props.color ? props.color + '-' : ''}effect`, props.disabled && 'is-disabled', props.fakeDisabled && 'is-fake-disabled', props.rightContent && 'row-grid', props.midtitle && 'with-midtitle', props.class),
    classList: props.classList,
    noRipple: !isClickable,
    ref: props.ref,
    onClick: typeof props.clickable === 'function' ? props.clickable : undefined,
    children: []
  });
  const previousContext = activeContext;
  activeContext = context;
  const children = typeof props.children === 'function' ? props.children() : props.children;
  activeContext = previousContext;
  appendContent(element, children);
  if(slots.title) element.append(slots.title);
  if(slots.midtitle) element.append(slots.midtitle);
  if(slots.subtitle) element.append(slots.subtitle);
  if(slots.icon) element.append(slots.icon);
  if(slots.checkboxField || slots.radioField) element.append(slots.checkboxField || slots.radioField);
  if(slots.rightContent) element.append(slots.rightContent);
  if(slots.media) element.append(slots.media);
  if(props['on:keydown']) {
    element.addEventListener('keydown', props['on:keydown']);
  } else if(props.tabIndex !== undefined && props.clickable) {
    element.addEventListener('keydown', (event) => {
      if(event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        element.click();
      }
    });
  }
  return element;
};

Row.RowPart = (props = {}) => renderRowPart(props.class, props.part);
Row.Row = (props = {}) => rowPair(props.class, props.left, props.right, props.rightAdditionalClass, props.rightSecondary);
Row.Title = (props = {}) => register('title', rowPair('title', props.children, props.titleRight, props.titleRightClass, props.titleRightSecondary));
Row.Midtitle = (props = {}) => register('midtitle', rowPair('midtitle', props.children));
Row.Subtitle = (props = {}) => register('subtitle', rowPair('subtitle', props.children, props.subtitleRight, undefined, false));
Row.Icon = (props = {}) => register('icon', IconTsx({icon: props.icon, class: classNames('row-icon', props.class)}));
Row.RightContent = (props = {}) => {
  const element = document.createElement('div');
  element.className = classNames('row-right', props.class);
  setElementProps(element, props, ['class', 'children']);
  appendContent(element, props.children);
  return register('rightContent', element);
};
Row.CheckboxField = (props = {}) => register('checkboxField', props.children);
Row.RadioField = (props = {}) => register('radioField', props.children);
Row.CheckboxFieldToggle = (props = {}) => register('checkboxFieldToggle', props.children);
Row.Media = (props = {}) => {
  const element = document.createElement('div');
  element.className = classNames('row-media', props.size && `row-media-${props.size}`, props.class);
  setElementProps(element, props, ['class', 'size', 'children']);
  appendContent(element, props.children);
  return register('media', element);
};

export default Row;
