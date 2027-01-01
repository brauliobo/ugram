import classNames from '@helpers/string/classNames';
import {appendContent} from '@components/sharedMedia/dom';

export function updateBadge(element, props = {}) {
  element.className = classNames(
    'badge',
    props.size && `badge-${props.size}`,
    props.color && `badge-${props.color}`,
    props.rectangle && 'badge-rectangle',
    !props.children && 'is-badge-empty',
    props.class
  );
  element.replaceChildren();
  appendContent(element, props.children);
  return element;
}

export default function Badge(props = {}) {
  return updateBadge(document.createElement(props.tag || 'span'), props);
}
