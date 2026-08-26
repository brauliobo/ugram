import {horizontalMenu} from '@components/horizontalMenu';
import Scrollable from '@components/scrollable2';
import classNames from '@helpers/string/classNames';
import {appendContent, setElementProps} from '@helpers/dom/appendContent';

const read = (value) => typeof value === 'function' ? value() : value;

const Tabs = (props = {}) => {
  const element = document.createElement('div');
  appendContent(element, props.children);
  return element;
};

Tabs.Menu = (props = {}) => {
  const element = document.createElement('div');
  element.className = classNames('menu-horizontal-div', props.class);
  element.id = props.id || '';
  setElementProps(element, props, ['class', 'id', 'children', 'ref']);
  appendContent(element, props.children);
  props.ref?.(element);
  return element;
};

Tabs.MenuTab = (props = {}) => {
  const element = document.createElement('div');
  element.className = classNames('menu-horizontal-div-item', props.class);
  const background = document.createElement('i');
  background.className = 'menu-horizontal-div-item-background';
  const label = document.createElement('div');
  label.className = 'menu-horizontal-div-item-span';
  appendContent(label, props.children);
  element.append(background, label);
  props.ref?.(element);
  return element;
};

Tabs.MenuScrollable = (props = {}) => {
  const element = document.createElement('div');
  element.className = classNames('menu-horizontal-scrollable', props.class);
  const scrollable = Scrollable({axis: 'x', ...(props.scrollableProps || {}), children: props.children});
  element.append(scrollable);
  props.ref?.(element);
  return element;
};

Tabs.MenuGradient = (props = {}) => {
  const element = document.createElement('div');
  element.className = classNames('menu-horizontal-gradient-container', props.className && props.className + '-container');
  const gradient = document.createElement('div');
  gradient.className = classNames('menu-horizontal-gradient', 'menu-horizontal-gradient-color-' + props.color, props.smaller && 'menu-horizontal-gradient-smaller', props.className);
  element.append(gradient);
  props.ref?.(element);
  return element;
};

Tabs.Content = (props = {}) => {
  const element = document.createElement('div');
  element.className = props.class || '';
  appendContent(element, props.children);
  props.ref?.(element);
  return element;
};

Tabs.ContentTab = (props = {}) => {
  const element = document.createElement('div');
  element.className = classNames(props.class, props.hide && 'hide');
  appendContent(element, props.children);
  return element;
};

Tabs.Simple = (props = {}) => {
  const className = props.class;
  const tabs = Tabs.Menu({class: `${className}-tabs`});
  const content = Tabs.Content({class: classNames(`${className}-contents`)});
  const menu = read(props.menu) || [];
  const items = read(props.content) || [];
  tabs.append(...menu.map((item) => Tabs.MenuTab({class: `${className}-tab`, children: item})));
  content.append(...items.map((item, index) => Tabs.ContentTab({class: `${className}-content`, hide: index !== read(props.tab), children: item})));
  const ret = Tabs({children: [tabs, content]});
  const selectTab = horizontalMenu(tabs, content, (tab) => props.onChange?.(tab));
  selectTab(read(props.tab));
  props.ref?.(ret);
  return ret;
};

export default Tabs;
