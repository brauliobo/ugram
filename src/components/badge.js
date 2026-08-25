import classNames from '@helpers/string/classNames';
import {appendContent} from '@components/sharedMedia/dom';

export default function Badge(props = {}) {
  const element = document.createElement(props.tag || 'span');
  element.className = classNames(
    'badge',
    props.size && `badge-${props.size}`,
    props.color && `badge-${props.color}`,
    props.rectangle && 'badge-rectangle',
    !props.children && 'is-badge-empty',
    props.class
  );
  appendContent(element, props.children);
  return element;
}
