export default function Space(props = {}) {
  const element = document.createElement('div');
  Object.assign(element, props);
  element.style.paddingTop = props.amount;
  if(props.withTransition) {
    element.style.transition = '.2s';
  }
  return element;
}
