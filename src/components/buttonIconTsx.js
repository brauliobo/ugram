import classNames from '@helpers/string/classNames';
import {appendContent, setElementProps} from '@helpers/dom/appendContent';
import Icon from '@components/icon';
import ripple from '@components/ripple';

export const ButtonIconTsx = (props = {}) => {
  const element = document.createElement(props.as || 'button');
  element.className = classNames('btn-icon', props.class);
  setElementProps(element, props, ['as', 'class', 'children', 'icon', 'noRipple']);
  if(props.icon) {
    element.append(Icon(props.icon));
  }
  appendContent(element, props.children);
  if(!props.noRipple) {
    ripple(element);
  }
  return element;
};
