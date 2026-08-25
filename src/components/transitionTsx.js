import TransitionSlider from '@components/transition';
import classNames from '@helpers/string/classNames';
import {appendContent, setElementProps} from '@helpers/dom/appendContent';

export function TransitionSliderTsx(props = {}) {
  const container = document.createElement('div');
  container.className = classNames('tabs-container', props.class);
  setElementProps(container, props, ['children', 'currentPage', 'class', 'tabClass']);
  const children = typeof props.children === 'function' ? props.children() : props.children;
  const values = Array.isArray(children) ? children : [children];
  for(const child of values) {
    const tab = document.createElement('div');
    tab.className = classNames('tabs-tab', props.tabClass);
    appendContent(tab, child);
    container.append(tab);
  }
  const transitionTo = TransitionSlider({...props, content: container});
  transitionTo(typeof props.currentPage === 'function' ? props.currentPage() : props.currentPage);
  return container;
}
