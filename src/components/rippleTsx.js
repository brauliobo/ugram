import ripple from '@components/ripple';

export const Ripple = (props = {}) => {
  const element = typeof props.children === 'function' ? props.children() : props.children;
  if(element) {
    const controller = ripple(element);
    element.destroyRipple = () => controller?.dispose();
  }
  return element;
};

export default Ripple;
