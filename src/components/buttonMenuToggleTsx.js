import ButtonMenuToggle from '@components/buttonMenuToggle';

export const ButtonMenuToggleTsx = (props = {}) => {
  const {class: className, ...rest} = props;
  const element = ButtonMenuToggle(rest);
  if(className) {
    element.classList.add(...className.split(' ').filter(Boolean));
  }
  return element;
};
