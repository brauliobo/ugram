import classNames from '@helpers/string/classNames';
import ripple from '@components/ripple';
import {appendContent, setElementProps} from '@helpers/dom/appendContent';

export default function RippleElement(props = {}) {
  const element = document.createElement(props.component || 'div');
  element.className = classNames(props.class, !props.noRipple && 'rp', !props.noRipple && props.rippleSquare && 'rp-square');
  if(props.classList) {
    for(const [className, enabled] of Object.entries(props.classList)) {
      element.classList.toggle(className, !!enabled);
    }
  }
  setElementProps(element, props, ['component', 'class', 'classList', 'children', 'noRipple', 'rippleSquare']);
  appendContent(element, props.children);
  const controller = props.noRipple ? undefined : ripple(element);
  element.destroy = () => controller?.dispose();
  return element;
}

export const Ripple = (props = {}) => props.children;
