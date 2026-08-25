import {i18n} from '@lib/langPack';
import {IconTsx} from '@components/iconTsx';
import classNames from '@helpers/string/classNames';
import ripple from '@components/ripple';
import {appendContent, setElementProps} from '@helpers/dom/appendContent';

function applyAsyncDisabled(button, result) {
  if(!(result instanceof Promise)) {
    return;
  }
  button.disabled = true;
  result.finally(() => {
    button.disabled = false;
  });
}

const Button = (props = {}) => {
  const element = document.createElement(props.as || 'button');
  element.className = classNames(
    props.class,
    props.primaryFilled && 'btn-primary btn-color-primary',
    props.primary && 'btn btn-primary primary',
    props.primaryTransparent && 'btn-primary primary btn-transparent',
    props.large && 'btn-large',
    props.onlyMobile && 'only-handhelds'
  );
  setElementProps(element, props, ['as', 'class', 'children', 'icon', 'iconAfter', 'iconClass', 'text', 'textArgs', 'primaryFilled', 'primary', 'primaryTransparent', 'large', 'onlyMobile', 'noRipple', 'rippleSquare', 'onClick']);
  if(props.icon) {
    element.append(IconTsx({icon: props.icon, class: classNames('button-icon', props.iconClass)}));
  }
  if(props.text) {
    appendContent(element, i18n(props.text, props.textArgs));
  } else {
    appendContent(element, props.children);
  }
  if(props.iconAfter) {
    element.append(IconTsx({icon: props.iconAfter, class: classNames('button-icon', props.iconClass)}));
  }
  if(!props.noRipple) {
    ripple(element);
    if(props.rippleSquare) {
      element.classList.add('rp-square');
    }
  }
  if(props.onClick) {
    element.addEventListener('click', (event) => {
      applyAsyncDisabled(element, props.onClick(event));
    });
  }
  return element;
};

Button.Corner = (props = {}) => Button({...props, class: classNames('btn-circle', 'btn-corner', 'z-depth-1', props.class), tabIndex: props.tabIndex ?? -1});
Button.Icon = (props = {}) => Button({...props, class: classNames('btn-icon', props.icon, props.class), tabIndex: props.tabIndex ?? -1});

export default Button;
