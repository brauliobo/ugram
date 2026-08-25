import classNames from '@helpers/string/classNames';

const contextDefault = {
  scrollPosition: 0,
  scrollSize: 0,
  clientSize: 0,
  offsetSize: 0,
  getDistanceToEnd: () => 0,
  container: undefined,
  onSizeChange: () => {},
  setScrollPositionSilently: () => {},
  checkForTriggers: () => {}
};
export const ScrollableContext = {id: Symbol('scrollable'), defaultValue: contextDefault};

export default function Scrollable(props = {}) {
  const axis = props.axis ?? 'y';
  const positionKey = axis === 'x' ? 'scrollLeft' : 'scrollTop';
  const sizeKey = axis === 'x' ? 'scrollWidth' : 'scrollHeight';
  const clientKey = axis === 'x' ? 'clientWidth' : 'clientHeight';
  const element = document.createElement('div');
  element.className = classNames('scrollable', `scrollable-${axis}`, props.class, props.relative && 'relative');
  if(props.classList) {
    for(const [className, enabled] of Object.entries(props.classList)) {
      element.classList.toggle(className, !!enabled);
    }
  }
  Object.assign(element.style, props.style || {});
  const updateBorders = () => {
    const atStart = element[positionKey] <= 0;
    const atEnd = element[sizeKey] - element[clientKey] - element[positionKey] <= 1;
    const borderMode = props.withBorders;
    if(!borderMode) return;
    const suffix = borderMode === 'manual' ? '-manual' : '';
    element.classList.toggle('scrolled-start' + suffix, atStart);
    element.classList.toggle('scrolled-end' + suffix, atEnd);
    element.classList.toggle('scrolled-only-start' + suffix, atStart && !atEnd);
    element.classList.toggle('scrolled-only-end' + suffix, atEnd && !atStart);
    element.classList.toggle('scrolled-none' + suffix, !atStart && !atEnd);
  };
  let previousPosition = 0;
  const onScroll = () => {
    updateBorders();
    const direction = element[positionKey] < previousPosition ? -1 : 1;
    previousPosition = element[positionKey];
    props.onScroll?.(element);
    const offset = props.onScrollOffset ?? 300;
    const distance = element[sizeKey] - element.clientHeight - element[positionKey];
    if(direction <= 0 && element[positionKey] <= offset) props.onScrolledTop?.();
    if(direction >= 0 && distance <= offset) props.onScrolledBottom?.();
  };
  element.addEventListener('scroll', onScroll, {passive: true});
  if(axis === 'x') {
    element.addEventListener('wheel', (event) => {
      if(!event.deltaX && element.scrollWidth > element.clientWidth) {
        element.scrollLeft += event.deltaY / 4;
        event.preventDefault();
      }
    }, {passive: false});
  }
  const value = {
    get scrollPosition() { return element[positionKey]; },
    get scrollSize() { return element[sizeKey]; },
    get clientSize() { return element[clientKey]; },
    get offsetSize() { return axis === 'x' ? element.offsetWidth : element.offsetHeight; },
    getDistanceToEnd() { return element[sizeKey] - element[positionKey] - (axis === 'x' ? element.offsetWidth : element.offsetHeight); },
    get container() { return element; },
    onSizeChange: updateBorders,
    setScrollPositionSilently(position) {
      previousPosition = position;
      element[positionKey] = position;
    },
    checkForTriggers: onScroll
  };
  props.contextRef?.(value);
  props.ref?.(element);
  const content = typeof props.children === 'function' ? props.children() : props.children;
  if(Array.isArray(content)) element.append(...content.filter(Boolean));
  else if(content) element.append(content);
  updateBorders();
  element.destroy = () => element.removeEventListener('scroll', onScroll);
  return element;
}
