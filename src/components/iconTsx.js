import classNames from '@helpers/string/classNames';
import {getIconContent} from '@components/icon';

export const IconTsx = (props = {}) => {
  const element = document.createElement('span');
  element.className = classNames('tgico', props.class);
  if(props.classList) {
    for(const [className, enabled] of Object.entries(props.classList)) {
      element.classList.toggle(className, !!enabled);
    }
  }
  element.textContent = getIconContent(props.icon);
  for(const [key, value] of Object.entries(props)) {
    if(key === 'icon' || key === 'class' || key === 'classList' || value === undefined || value === null) {
      continue;
    }
    if(key.startsWith('on') && typeof value === 'function') {
      element.addEventListener(key.slice(2).replace(/^:/, '').toLowerCase(), value);
    } else if(key === 'ref' && typeof value === 'function') {
      value(element);
    } else if(key === 'aria-hidden' || key === 'aria-label' || key === 'role') {
      element.setAttribute(key, String(value));
    }
  }
  return element;
};
