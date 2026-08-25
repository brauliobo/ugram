import {i18n} from '@lib/langPack';
import classNames from '@helpers/string/classNames';
import {appendContent, setElementProps} from '@helpers/dom/appendContent';

const className = 'sidebar-left-section';

function makeContent(contentProps = {}) {
  const content = document.createElement('div');
  content.className = classNames(className + '-content', contentProps.class);
  setElementProps(content, contentProps, ['class', 'children']);
  appendContent(content, contentProps.children);
  return content;
}

function renderLabel(value, args) {
  return typeof value === 'string' ? i18n(value, args) : value;
}

export default function Section(props = {}) {
  const container = document.createElement('div');
  container.className = classNames(className + '-container', props.class);
  setElementProps(container, props, ['class', 'children', 'caption', 'captionArgs', 'captionTop', 'captionOld', 'captionRef', 'contentProps', 'name', 'nameArgs', 'nameRef', 'nameRight', 'innerClass', 'noContent', 'noShadow', 'noDelimiter', 'noMarginBottom']);
  const caption = props.caption ? makeContent({class: className + '-caption', children: renderLabel(props.caption, props.captionArgs)}) : undefined;
  const appendCaption = () => caption && container.append(caption);
  if(caption && props.captionTop) {
    appendCaption();
  }
  if(!props.noContent) {
    const section = document.createElement('div');
    section.className = classNames(className, props.noShadow && 'no-shadow', props.noDelimiter && 'no-delimiter', props.innerClass, props.noMarginBottom && 'no-margin-bottom');
    const content = makeContent(props.contentProps);
    if(props.name) {
      const name = document.createElement('div');
      name.className = classNames('sidebar-left-h2', className + '-name');
      appendContent(name, renderLabel(props.name, props.nameArgs));
      if(props.nameRight) {
        const right = document.createElement('div');
        right.className = className + '-name-right';
        appendContent(right, props.nameRight);
        name.append(right);
      }
      props.nameRef?.(name);
      content.append(name);
    }
    appendContent(content, props.children);
    section.append(content);
    container.append(section);
    if(caption && !props.captionTop && props.captionOld) {
      appendCaption();
    }
  }
  if(caption && !props.captionTop && !props.captionOld) {
    appendCaption();
  }
  props.captionRef?.(caption);
  return container;
}
