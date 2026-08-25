import classNames from '@helpers/string/classNames';
import styles from './staticCheckbox.module.scss';

export const StaticCheckbox = (props = {}) => {
  const element = document.createElement('div');
  element.className = classNames(styles.Checkbox, props.class);
  element.classList.toggle(styles.checked, !!props.checked);
  element.classList.toggle(styles.round, !!props.round);
  for(const [className, enabled] of Object.entries(props.classList || {})) {
    element.classList.toggle(className, !!enabled);
  }
  const border = document.createElement('div');
  border.className = styles.Border;
  const background = document.createElement('div');
  background.className = styles.Background;
  const check = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  check.classList.add(styles.Check);
  check.setAttribute('viewBox', '0 0 24 24');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', props.cross ? '#checkbox-cross' : '#check');
  if(!props.cross) {
    use.setAttribute('x', '-1');
  }
  check.append(use);
  element.append(border, background, check);
  return element;
};
